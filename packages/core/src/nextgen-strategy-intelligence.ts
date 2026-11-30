import type { NextGenMarketConditionSnapshot } from "./nextgen-market-intelligence.js";

export type RegimeCompatibilityStatus =
  | "SUPPORTED"
  | "NEUTRAL"
  | "UNSUPPORTED"
  | "INSUFFICIENT_EVIDENCE";

export type StrategyRegimeTradeInput = {
  regime: string;
  netReturnR: number;
  maxDrawdownPct?: number;
};

export type StrategyRegimeSummaryInput = {
  regime: string;
  trades: number;
  expectancyR: number;
  profitFactor: number;
  maxDrawdownPct?: number;
  winRate?: number;
  ci95?: [number, number] | null;
};

export type StrategyRegimeCompatibility = {
  regime: string;
  status: RegimeCompatibilityStatus;
  trades: number;
  sampleSufficient: boolean;
  minRequiredTrades: number;
  expectancyR: number | null;
  profitFactor: number | null;
  maxDrawdownPct: number | null;
  winRate: number | null;
  ci95: [number, number] | null;
  rationale: string;
};

export type StrategyQualificationState =
  | "DISABLED"
  | "INCONCLUSIVE"
  | "SHADOW_ELIGIBLE"
  | "QUALIFIED";

export type StrategySelectionIntelligence = {
  strategyId: string;
  configHash: string;
  strategyStatus: StrategyQualificationState;
  tradingExecution: false;
  autoPromotionAllowed: false;
  setupValid: boolean;
  currentRegime: string;
  currentRegimeCompatibility: RegimeCompatibilityStatus;
  currentRegimeEvidence: StrategyRegimeCompatibility | null;
  overallCompatibilityScore: number;
  compatibilitySummary: StrategyRegimeCompatibility[];
  blockingReasons: string[];
  advisoryNote: string;
};

const MIN_REGIME_TRADES = 15;

function round4(n: number): number {
  return Number(n.toFixed(4));
}

function classifyCompatibility(input: {
  trades: number;
  expectancyR: number;
  profitFactor: number;
  ci95: [number, number] | null;
  minRequiredTrades: number;
}): { status: RegimeCompatibilityStatus; rationale: string } {
  if (input.trades < input.minRequiredTrades) {
    return {
      status: "INSUFFICIENT_EVIDENCE",
      rationale: `Insufficient evidence (${input.trades} trades < ${input.minRequiredTrades} required).`
    };
  }
  const ciLower = input.ci95 ? input.ci95[0] : null;
  if (input.expectancyR > 0.05 && input.profitFactor >= 1.15 && (ciLower === null || ciLower > -0.05)) {
    return {
      status: "SUPPORTED",
      rationale: `Positive cost-adjusted expectancy (${round4(input.expectancyR)}R) and PF ${round4(input.profitFactor)}.`
    };
  }
  if (input.expectancyR < -0.02 || input.profitFactor < 0.95) {
    return {
      status: "UNSUPPORTED",
      rationale: `Negative or sub-breakeven expectancy (${round4(input.expectancyR)}R, PF ${round4(input.profitFactor)}).`
    };
  }
  return {
    status: "NEUTRAL",
    rationale: `Borderline performance (${round4(input.expectancyR)}R, PF ${round4(input.profitFactor)}).`
  };
}

/**
 * Evaluates historical strategy compatibility per market regime from either
 * trade-level records or pre-aggregated regime summaries.
 */
export function evaluateStrategyRegimeCompatibility(input: {
  trades?: readonly StrategyRegimeTradeInput[];
  summaries?: readonly StrategyRegimeSummaryInput[];
  minRequiredTrades?: number;
}): StrategyRegimeCompatibility[] {
  const minTrades = input.minRequiredTrades ?? MIN_REGIME_TRADES;

  if (input.summaries && input.summaries.length > 0) {
    return input.summaries.map((s) => {
      const ci95 = s.ci95 ?? null;
      const { status, rationale } = classifyCompatibility({
        trades: s.trades,
        expectancyR: s.expectancyR,
        profitFactor: s.profitFactor,
        ci95,
        minRequiredTrades: minTrades
      });
      return {
        regime: s.regime,
        status,
        trades: s.trades,
        sampleSufficient: s.trades >= minTrades,
        minRequiredTrades: minTrades,
        expectancyR: s.trades > 0 ? round4(s.expectancyR) : null,
        profitFactor: s.trades > 0 ? round4(s.profitFactor) : null,
        maxDrawdownPct: s.maxDrawdownPct !== undefined ? round4(s.maxDrawdownPct) : null,
        winRate: s.winRate !== undefined ? round4(s.winRate) : null,
        ci95,
        rationale
      };
    });
  }

  const byRegime = new Map<string, StrategyRegimeTradeInput[]>();
  for (const t of input.trades ?? []) {
    if (!Number.isFinite(t.netReturnR)) continue;
    const list = byRegime.get(t.regime) ?? [];
    list.push(t);
    byRegime.set(t.regime, list);
  }

  const out: StrategyRegimeCompatibility[] = [];
  for (const [regime, list] of byRegime.entries()) {
    const n = list.length;
    const returns = list.map((x) => x.netReturnR);
    const mean = returns.reduce((a, b) => a + b, 0) / n;
    const wins = returns.filter((r) => r > 0);
    const losses = returns.filter((r) => r < 0);
    const grossWin = wins.reduce((a, b) => a + b, 0);
    const grossLoss = Math.abs(losses.reduce((a, b) => a + b, 0));
    const pf = grossLoss > 0 ? grossWin / grossLoss : grossWin > 0 ? 99 : 0;
    const winRate = wins.length / n;

    let variance = 0;
    if (n > 1) {
      variance = returns.reduce((s, r) => s + (r - mean) ** 2, 0) / (n - 1);
    }
    const se = n > 1 ? Math.sqrt(variance / n) : 0;
    const ci95: [number, number] | null = n > 1 ? [round4(mean - 1.96 * se), round4(mean + 1.96 * se)] : null;

    // Sequential equity drawdown in R-units normalized as % of 100R baseline if not provided
    let peak = 0;
    let eq = 0;
    let maxDd = 0;
    for (const r of returns) {
      eq += r;
      if (eq > peak) peak = eq;
      const dd = peak - eq;
      if (dd > maxDd) maxDd = dd;
    }

    const { status, rationale } = classifyCompatibility({
      trades: n,
      expectancyR: mean,
      profitFactor: pf,
      ci95,
      minRequiredTrades: minTrades
    });

    out.push({
      regime,
      status,
      trades: n,
      sampleSufficient: n >= minTrades,
      minRequiredTrades: minTrades,
      expectancyR: round4(mean),
      profitFactor: round4(pf),
      maxDrawdownPct: round4(maxDd),
      winRate: round4(winRate),
      ci95,
      rationale
    });
  }

  return out.sort((a, b) => a.regime.localeCompare(b.regime));
}

/**
 * Assesses strategy selection intelligence by combining historical regime
 * compatibility, current market condition snapshot, statistical qualification,
 * and setup validity — strictly without promoting or activating any strategy.
 */
export function assessStrategySelectionIntelligence(input: {
  strategyId: string;
  configHash: string;
  strategyStatus: StrategyQualificationState;
  marketSnapshot: NextGenMarketConditionSnapshot;
  regimeCompatibility: readonly StrategyRegimeCompatibility[];
  setupValid: boolean;
  qualified?: boolean;
}): StrategySelectionIntelligence {
  const blockingReasons: string[] = [];

  if (input.marketSnapshot.dataBlocked) {
    blockingReasons.push("MARKET_DATA_BLOCKED");
  }
  if (!input.setupValid) {
    blockingReasons.push("SETUP_INVALID");
  }
  if (input.strategyStatus === "DISABLED" || input.strategyStatus === "INCONCLUSIVE" || !input.qualified) {
    blockingReasons.push(`STRATEGY_${input.strategyStatus}_NOT_PROMOTED`);
  }

  const currentMatch =
    input.regimeCompatibility.find((r) => r.regime === input.marketSnapshot.regime) ?? null;
  const currentStatus: RegimeCompatibilityStatus = currentMatch
    ? currentMatch.status
    : "INSUFFICIENT_EVIDENCE";

  if (currentStatus === "UNSUPPORTED") {
    blockingReasons.push("REGIME_UNSUPPORTED");
  } else if (currentStatus === "INSUFFICIENT_EVIDENCE") {
    blockingReasons.push("REGIME_INSUFFICIENT_EVIDENCE");
  }

  if (input.marketSnapshot.changePointWarning) {
    blockingReasons.push("CAUSAL_CHANGE_POINT_WARNING");
  }

  // Score 0..100 reflecting evidence-backed compatibility (never an execution trigger)
  let score = 50;
  if (currentStatus === "SUPPORTED") score = 80;
  else if (currentStatus === "NEUTRAL") score = 55;
  else if (currentStatus === "UNSUPPORTED") score = 20;
  else score = 35;

  if (input.marketSnapshot.higherTimeframeAgreement !== null) {
    score += Math.round((input.marketSnapshot.higherTimeframeAgreement - 0.5) * 20);
  }
  if (input.marketSnapshot.changePointWarning) score -= 15;
  if (input.marketSnapshot.dataBlocked || !input.setupValid) score = Math.min(score, 20);
  score = Math.max(0, Math.min(100, score));

  const advisoryNote =
    input.strategyStatus === "DISABLED" || input.strategyStatus === "INCONCLUSIVE"
      ? `${input.strategyId} remains ${input.strategyStatus}; research intelligence only (no execution or promotion).`
      : `${input.strategyId} regime=${input.marketSnapshot.regime} compatibility=${currentStatus} (research advisory only).`;

  return {
    strategyId: input.strategyId,
    configHash: input.configHash,
    strategyStatus: input.strategyStatus,
    tradingExecution: false,
    autoPromotionAllowed: false,
    setupValid: input.setupValid,
    currentRegime: input.marketSnapshot.regime,
    currentRegimeCompatibility: currentStatus,
    currentRegimeEvidence: currentMatch,
    overallCompatibilityScore: score,
    compatibilitySummary: [...input.regimeCompatibility],
    blockingReasons,
    advisoryNote
  };
}
