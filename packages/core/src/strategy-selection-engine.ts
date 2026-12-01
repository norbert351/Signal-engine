import type { StrategyCandidateSignal } from "./strategy-intelligence-catalogue.js";

export type StrategyQualificationStatus =
  | "QUALIFIED"
  | "SHADOW_ONLY"
  | "RESEARCH_RETAINED"
  | "INSUFFICIENT_EVIDENCE"
  | "RETIRED";

export type StrategySelectionInput = {
  symbol: string;
  timeframe: "15m" | "1h" | "4h" | "1d";
  currentRegime: string;
  dataFreshnessOk: boolean;
  candidates: ReadonlyArray<{
    signal: StrategyCandidateSignal;
    qualificationStatus: StrategyQualificationStatus;
    suitableRegimes: readonly string[];
    historicalExpectancyR: number;
    historicalOosPf: number;
    clusterCiLowerR: number;
    correlationGroup: string;
  }>;
};

export type StrategySelectionDecision = {
  symbol: string;
  timeframe: string;
  decision: "LONG" | "SHORT" | "NO_TRADE";
  selectedSignal: StrategyCandidateSignal | null;
  independentConfirmationCount: number;
  confidenceTier: "HIGH" | "MODERATE" | "UNQUALIFIED_OR_NO_TRADE";
  reasons: string[];
  rejectionReasons: string[];
};

/**
 * Deterministic Strategy Intelligence & Selection Layer (Phase H).
 * - Never allows RETIRED, INSUFFICIENT_EVIDENCE, or RESEARCH_RETAINED strategies to emit an approved signal.
 * - Deduplicates correlated strategies sharing the same correlationGroup.
 * - Returns NO_TRADE whenever data is stale, regime is unsuitable, signals conflict, or no qualified candidate exists.
 */
export function selectActionableSignal(input: StrategySelectionInput): StrategySelectionDecision {
  const rejectionReasons: string[] = [];
  if (!input.dataFreshnessOk) {
    return {
      symbol: input.symbol,
      timeframe: input.timeframe,
      decision: "NO_TRADE",
      selectedSignal: null,
      independentConfirmationCount: 0,
      confidenceTier: "UNQUALIFIED_OR_NO_TRADE",
      reasons: [],
      rejectionReasons: ["STALE_MARKET_DATA"]
    };
  }

  const eligible = input.candidates.filter((c) => {
    if (c.qualificationStatus !== "QUALIFIED") {
      rejectionReasons.push(`${c.signal.strategyId}:STATUS_${c.qualificationStatus}`);
      return false;
    }
    if (!c.suitableRegimes.includes(input.currentRegime)) {
      rejectionReasons.push(`${c.signal.strategyId}:UNSUITABLE_REGIME_${input.currentRegime}`);
      return false;
    }
    if (c.historicalExpectancyR <= 0 || c.historicalOosPf < 1.15) {
      rejectionReasons.push(`${c.signal.strategyId}:WEAK_HISTORICAL_EXPECTANCY`);
      return false;
    }
    return true;
  });

  if (eligible.length === 0) {
    return {
      symbol: input.symbol,
      timeframe: input.timeframe,
      decision: "NO_TRADE",
      selectedSignal: null,
      independentConfirmationCount: 0,
      confidenceTier: "UNQUALIFIED_OR_NO_TRADE",
      reasons: [],
      rejectionReasons: rejectionReasons.length > 0 ? rejectionReasons : ["NO_ELIGIBLE_CANDIDATES"]
    };
  }

  const hasLong = eligible.some((e) => e.signal.direction === "LONG");
  const hasShort = eligible.some((e) => e.signal.direction === "SHORT");
  if (hasLong && hasShort) {
    return {
      symbol: input.symbol,
      timeframe: input.timeframe,
      decision: "NO_TRADE",
      selectedSignal: null,
      independentConfirmationCount: 0,
      confidenceTier: "UNQUALIFIED_OR_NO_TRADE",
      reasons: [],
      rejectionReasons: ["CONFLICTING_QUALIFIED_DIRECTIONS"]
    };
  }

  const sorted = [...eligible].sort(
    (a, b) => b.historicalExpectancyR - a.historicalExpectancyR || b.historicalOosPf - a.historicalOosPf
  );
  const uniqueGroups = new Set(sorted.map((s) => s.correlationGroup));
  const best = sorted[0]!;

  return {
    symbol: input.symbol,
    timeframe: input.timeframe,
    decision: best.signal.direction,
    selectedSignal: best.signal,
    independentConfirmationCount: uniqueGroups.size,
    confidenceTier: uniqueGroups.size >= 2 && best.clusterCiLowerR > 0 ? "HIGH" : "MODERATE",
    reasons: [
      `Selected ${best.signal.strategyId} (${best.signal.direction}) in regime ${input.currentRegime}`,
      `Independent correlation groups agreeing: ${uniqueGroups.size}`
    ],
    rejectionReasons
  };
}
