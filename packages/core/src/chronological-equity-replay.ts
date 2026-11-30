import { evaluatePortfolioRiskAndConcentration, type ProgrammePortfolioTradeRecord } from "./entry-exit-portfolio-risk.js";
import type { ResearchTradeEvidence } from "./research-trade-evidence.js";

export type EquityReplayPoint = {
  timestamp: string;
  tradeId: string;
  symbol: string;
  direction: "LONG" | "SHORT";
  netReturnR: number;
  grossReturnR: number;
  cumNetR: number;
  cumGrossR: number;
  equityUsd: number;
  peakEquityUsd: number;
  drawdownPct: number;
  concurrentOpenAtEntry: number;
};

export type SplitReplaySummary = {
  trades: number;
  grossExpectancyR: number | null;
  netExpectancyR: number | null;
  profitFactor: number | null;
  winRate: number | null;
};

export type ChronologicalEquityReplayResult = {
  replayVersion: "replay-v1";
  hypotheticalOnly: true;
  actualAccountExposureKnown: false;
  assumptions: {
    initialCapitalUsd: number;
    riskPerTradePct: number;
    maxConcurrentOpen: number | null;
    maxSameDirection: number | null;
    ambiguousResolution: "CONSERVATIVE_SL_FIRST";
  };
  inputTradeCount: number;
  acceptedTradeCount: number;
  excludedTradeCount: number;
  exclusionReasons: Record<string, number>;
  initialCapitalUsd: number;
  finalEquityUsd: number;
  cumulativeNetR: number;
  cumulativeGrossR: number;
  grossExpectancyR: number | null;
  netExpectancyR: number | null;
  profitFactor: number | null;
  winRate: number | null;
  maxDrawdownPct: number;
  maxDrawdownDurationMs: number;
  maxRecoveryDurationMs: number;
  maxConsecutiveLosses: number;
  maxConcurrentOpenObserved: number;
  exposureUtilizationPct: number;
  perSymbol: Record<string, { trades: number; netR: number; grossR: number; expectancyR: number }>;
  perRegime: Record<string, { trades: number; netR: number; expectancyR: number; profitFactor: number }>;
  bySplit: Record<string, SplitReplaySummary>;
  portfolioConcentration: ReturnType<typeof evaluatePortfolioRiskAndConcentration>;
  equityCurve: EquityReplayPoint[];
};

function round4(n: number): number {
  return Number(n.toFixed(4));
}

function summarizeBucket(trades: readonly ResearchTradeEvidence[]): SplitReplaySummary {
  const n = trades.length;
  if (n === 0) {
    return { trades: 0, grossExpectancyR: null, netExpectancyR: null, profitFactor: null, winRate: null };
  }
  const nets = trades.map((t) => t.netReturnR!);
  const gross = trades.map((t) => t.grossReturnR!);
  const wins = nets.filter((r) => r > 0);
  const losses = nets.filter((r) => r < 0);
  const gw = wins.reduce((a, b) => a + b, 0);
  const gl = Math.abs(losses.reduce((a, b) => a + b, 0));
  return {
    trades: n,
    grossExpectancyR: round4(gross.reduce((a, b) => a + b, 0) / n),
    netExpectancyR: round4(nets.reduce((a, b) => a + b, 0) / n),
    profitFactor: gl > 0 ? round4(gw / gl) : gw > 0 ? 99 : 0,
    winRate: round4(wins.length / n)
  };
}

/**
 * Deterministic chronological equity reconstruction from canonical ResearchTradeEvidence.
 * Extends evaluatePortfolioRiskAndConcentration without duplicating concentration math.
 */
export function replayChronologicalEquity(input: {
  trades: readonly ResearchTradeEvidence[];
  initialCapitalUsd?: number;
  riskPerTradePct?: number;
  maxConcurrentOpen?: number | null;
  maxSameDirection?: number | null;
  includeCurve?: boolean;
}): ChronologicalEquityReplayResult {
  const initialCapitalUsd = input.initialCapitalUsd ?? 100_000;
  const riskPerTradePct = input.riskPerTradePct ?? 0.01;
  const maxConcurrentOpen = input.maxConcurrentOpen === undefined ? 5 : input.maxConcurrentOpen;
  const maxSameDirection = input.maxSameDirection === undefined ? 2 : input.maxSameDirection;
  const includeCurve = input.includeCurve ?? true;

  const exclusionReasons: Record<string, number> = {};
  const addExcl = (r: string) => {
    exclusionReasons[r] = (exclusionReasons[r] ?? 0) + 1;
  };

  const seenIds = new Set<string>();
  const eligible: Array<{ trade: ResearchTradeEvidence; entryMs: number; exitMs: number }> = [];

  for (const t of input.trades) {
    if (seenIds.has(t.tradeId)) {
      addExcl("DUPLICATE_TRADE_ID");
      continue;
    }
    seenIds.add(t.tradeId);

    if (t.lifecycleStatus !== "CLOSED") {
      addExcl(`LIFECYCLE_${t.lifecycleStatus}`);
      continue;
    }
    const entryMs = Date.parse(t.entryTimestamp);
    const exitMs = t.exitTimestamp ? Date.parse(t.exitTimestamp) : NaN;
    if (!Number.isFinite(entryMs) || !Number.isFinite(exitMs) || exitMs < entryMs) {
      addExcl("INVALID_TIMESTAMPS");
      continue;
    }
    if (
      t.netReturnR === null ||
      !Number.isFinite(t.netReturnR) ||
      t.grossReturnR === null ||
      !Number.isFinite(t.grossReturnR)
    ) {
      addExcl("MISSING_RETURN_R");
      continue;
    }
    eligible.push({ trade: t, entryMs, exitMs });
  }

  // Deterministic chronological sort by entryMs for overlap-cap admission, then exitMs, symbol, tradeId
  const byEntry = [...eligible].sort(
    (a, b) =>
      a.entryMs - b.entryMs ||
      a.exitMs - b.exitMs ||
      a.trade.symbol.localeCompare(b.trade.symbol) ||
      a.trade.tradeId.localeCompare(b.trade.tradeId)
  );

  const admitted: Array<{ trade: ResearchTradeEvidence; entryMs: number; exitMs: number; concurrentAtEntry: number }> = [];
  let active: Array<{ exitMs: number; direction: "LONG" | "SHORT" }> = [];

  for (const item of byEntry) {
    active = active.filter((a) => a.exitMs > item.entryMs);
    if (maxConcurrentOpen !== null && active.length >= maxConcurrentOpen) {
      addExcl("PORTFOLIO_MAX_CONCURRENT_CAP");
      continue;
    }
    if (
      maxSameDirection !== null &&
      active.filter((a) => a.direction === item.trade.direction).length >= maxSameDirection
    ) {
      addExcl("PORTFOLIO_SAME_DIRECTION_CAP");
      continue;
    }
    active.push({ exitMs: item.exitMs, direction: item.trade.direction });
    admitted.push({ ...item, concurrentAtEntry: active.length });
  }

  // Replay realized equity chronologically by exitMs (tie-break entryMs, symbol, tradeId)
  const byExit = [...admitted].sort(
    (a, b) =>
      a.exitMs - b.exitMs ||
      a.entryMs - b.entryMs ||
      a.trade.symbol.localeCompare(b.trade.symbol) ||
      a.trade.tradeId.localeCompare(b.trade.tradeId)
  );

  let equityUsd = initialCapitalUsd;
  let peakEquityUsd = initialCapitalUsd;
  let peakTimeMs = byExit[0]?.exitMs ?? 0;
  let ddStartMs: number | null = null;
  let maxDdPct = 0;
  let maxDdDurMs = 0;
  let maxRecDurMs = 0;
  let cumNetR = 0;
  let cumGrossR = 0;
  let consecLosses = 0;
  let maxConsecLosses = 0;
  let maxConcurrentOpenObserved = 0;

  const equityCurve: EquityReplayPoint[] = [];
  const perSymbolAcc: Record<string, { trades: number; netR: number; grossR: number }> = {};
  const perRegimeTrades: Record<string, ResearchTradeEvidence[]> = {};
  const bySplitTrades: Record<string, ResearchTradeEvidence[]> = {};
  const portfolioRecords: ProgrammePortfolioTradeRecord[] = [];

  for (const item of byExit) {
    const t = item.trade;
    const netR = t.netReturnR!;
    const grossR = t.grossReturnR!;
    cumNetR += netR;
    cumGrossR += grossR;
    equityUsd = Math.max(1e-6, equityUsd * (1 + netR * riskPerTradePct));
    if (item.concurrentAtEntry > maxConcurrentOpenObserved) {
      maxConcurrentOpenObserved = item.concurrentAtEntry;
    }

    if (equityUsd >= peakEquityUsd) {
      if (ddStartMs !== null) {
        maxRecDurMs = Math.max(maxRecDurMs, item.exitMs - ddStartMs);
        ddStartMs = null;
      }
      peakEquityUsd = equityUsd;
      peakTimeMs = item.exitMs;
    } else {
      if (ddStartMs === null) ddStartMs = peakTimeMs;
      const ddPct = ((peakEquityUsd - equityUsd) / peakEquityUsd) * 100;
      if (ddPct > maxDdPct) maxDdPct = ddPct;
      maxDdDurMs = Math.max(maxDdDurMs, item.exitMs - ddStartMs);
    }

    if (netR < 0) {
      consecLosses += 1;
      if (consecLosses > maxConsecLosses) maxConsecLosses = consecLosses;
    } else {
      consecLosses = 0;
    }

    const symEntry = (perSymbolAcc[t.symbol] ??= { trades: 0, netR: 0, grossR: 0 });
    symEntry.trades += 1;
    symEntry.netR += netR;
    symEntry.grossR += grossR;

    const reg = t.entryRegime ?? "UNKNOWN";
    (perRegimeTrades[reg] ??= []).push(t);

    const spl = t.split ?? "UNSPECIFIED";
    (bySplitTrades[spl] ??= []).push(t);

    portfolioRecords.push({
      symbol: t.symbol,
      strategyId: t.strategyId,
      direction: t.direction,
      entryTimeMs: item.entryMs,
      exitTimeMs: item.exitMs,
      riskPct: riskPerTradePct,
      netR
    });

    if (includeCurve) {
      const ddPct = peakEquityUsd > 0 ? ((peakEquityUsd - equityUsd) / peakEquityUsd) * 100 : 0;
      equityCurve.push({
        timestamp: t.exitTimestamp!,
        tradeId: t.tradeId,
        symbol: t.symbol,
        direction: t.direction,
        netReturnR: round4(netR),
        grossReturnR: round4(grossR),
        cumNetR: round4(cumNetR),
        cumGrossR: round4(cumGrossR),
        equityUsd: Number(equityUsd.toFixed(2)),
        peakEquityUsd: Number(peakEquityUsd.toFixed(2)),
        drawdownPct: Number(ddPct.toFixed(4)),
        concurrentOpenAtEntry: item.concurrentAtEntry
      });
    }
  }

  const acceptedTrades = byExit.map((x) => x.trade);
  const overallSummary = summarizeBucket(acceptedTrades);

  const perSymbol: ChronologicalEquityReplayResult["perSymbol"] = {};
  for (const [sym, v] of Object.entries(perSymbolAcc)) {
    perSymbol[sym] = {
      trades: v.trades,
      netR: round4(v.netR),
      grossR: round4(v.grossR),
      expectancyR: round4(v.netR / v.trades)
    };
  }

  const perRegime: ChronologicalEquityReplayResult["perRegime"] = {};
  for (const [reg, list] of Object.entries(perRegimeTrades)) {
    const s = summarizeBucket(list);
    perRegime[reg] = {
      trades: s.trades,
      netR: round4(list.reduce((a, b) => a + b.netReturnR!, 0)),
      expectancyR: s.netExpectancyR ?? 0,
      profitFactor: s.profitFactor ?? 0
    };
  }

  const bySplit: Record<string, SplitReplaySummary> = {};
  for (const [spl, list] of Object.entries(bySplitTrades)) {
    bySplit[spl] = summarizeBucket(list);
  }

  // Approximate exposure utilization: sum of holding spans / total replay span
  let exposureUtilizationPct = 0;
  if (byExit.length > 0 && maxConcurrentOpen && maxConcurrentOpen > 0) {
    const minT = Math.min(...byExit.map((x) => x.entryMs));
    const maxT = Math.max(...byExit.map((x) => x.exitMs));
    const totalSpan = Math.max(1, maxT - minT);
    const totalHold = byExit.reduce((s, x) => s + Math.max(0, x.exitMs - x.entryMs), 0);
    exposureUtilizationPct = Number(
      Math.min(100, (totalHold / (totalSpan * maxConcurrentOpen)) * 100).toFixed(2)
    );
  }

  const excludedTradeCount = input.trades.length - acceptedTrades.length;

  return {
    replayVersion: "replay-v1",
    hypotheticalOnly: true,
    actualAccountExposureKnown: false,
    assumptions: {
      initialCapitalUsd,
      riskPerTradePct,
      maxConcurrentOpen,
      maxSameDirection,
      ambiguousResolution: "CONSERVATIVE_SL_FIRST"
    },
    inputTradeCount: input.trades.length,
    acceptedTradeCount: acceptedTrades.length,
    excludedTradeCount,
    exclusionReasons,
    initialCapitalUsd,
    finalEquityUsd: Number(equityUsd.toFixed(2)),
    cumulativeNetR: round4(cumNetR),
    cumulativeGrossR: round4(cumGrossR),
    grossExpectancyR: overallSummary.grossExpectancyR,
    netExpectancyR: overallSummary.netExpectancyR,
    profitFactor: overallSummary.profitFactor,
    winRate: overallSummary.winRate,
    maxDrawdownPct: Number(maxDdPct.toFixed(4)),
    maxDrawdownDurationMs: maxDdDurMs,
    maxRecoveryDurationMs: maxRecDurMs,
    maxConsecutiveLosses: maxConsecLosses,
    maxConcurrentOpenObserved,
    exposureUtilizationPct,
    perSymbol,
    perRegime,
    bySplit,
    portfolioConcentration: evaluatePortfolioRiskAndConcentration(portfolioRecords),
    equityCurve
  };
}
