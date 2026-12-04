import type { StrategyCandidateSignal } from "./strategy-intelligence-catalogue.js";

export type StrategyQualificationStatus =
  | "QUALIFIED"
  | "SHADOW_ONLY"
  | "RESEARCH_RETAINED"
  | "INSUFFICIENT_EVIDENCE"
  | "RETIRED";

/**
 * Authoritative frozen strategy eligibility registry (Phase C & Phase G).
 * No strategy in this registry can bypass its frozen classification via caller-supplied status.
 */
export const FROZEN_STRATEGY_ELIGIBILITY_REGISTRY: Readonly<Record<string, StrategyQualificationStatus>> = {
  // 19 Retired strategies (excluded from active research & signal generation)
  "NX-INTRA-15M-SWEEP-BMS-V1": "RETIRED",
  "NX-INTRA-15M-VOL-BREAKOUT-V1": "RETIRED",
  "NX-INTRA-1H-EMA-PULLBACK-V1": "RETIRED",
  "NX-INTRA-1H-MS-REGIME-V1": "RETIRED",
  "NX-INTRA-1H-OB-CHOCH-V1": "RETIRED",
  "NX-INTRA-1H-VWAP-SR-CROSS-V1": "RETIRED",
  "NX-SWING-4H-MS-BOS-V1": "RETIRED",
  "NX-SWING-4H-OB-MITIGATION-V1": "RETIRED",
  "NX-SWING-4H-STAGE-REV-V1": "RETIRED",
  "SQ-INTRA-1H-BOS-RETEST-V1": "RETIRED",
  "SQ-INTRA-1H-SWEEP-REV-V1": "RETIRED",
  "SQ-SWING-4H-BOS-RETEST-V1": "RETIRED",
  "SQ-SWING-4H-FVG-MITIGATION-V1": "RETIRED",
  "ema-trend-pullback": "RETIRED",
  "market-structure-continuation": "RETIRED",
  "range-breakout-retest": "RETIRED",
  "support-resistance-rejection": "RETIRED",
  "trend-reversal-momentum": "RETIRED",
  "volatility-expansion-breakout": "RETIRED",
  // 5 Insufficient evidence (existing) + 3 DB event_strategy_configs aliases
  "SQ-SWING-1D-VOL-EXP-TREND-V1": "INSUFFICIENT_EVIDENCE",
  "SQ-SWING-1D-SWEEP-CONT-V1": "INSUFFICIENT_EVIDENCE",
  "fed-rate-surprise": "INSUFFICIENT_EVIDENCE",
  "cpi-momentum-breakout": "INSUFFICIENT_EVIDENCE",
  "nfp-volatility-expansion": "INSUFFICIENT_EVIDENCE",
  "pre-event-positioning": "INSUFFICIENT_EVIDENCE",
  "post-event-momentum": "INSUFFICIENT_EVIDENCE",
  "post-event-reversal": "INSUFFICIENT_EVIDENCE",
  // 4 Preserved & 1 Research-retained (not live-qualified)
  "SQ-INTRA-1H-VOL-EXP-V1": "RESEARCH_RETAINED",
  "SQ-SWING-4H-DAILY-PULLBACK-V1": "RESEARCH_RETAINED",
  "NX-SWING-1D-DONCHIAN-TREND-V1": "SHADOW_ONLY",
  "NX-SWING-1D-PULLBACK-SWING-V1": "RESEARCH_RETAINED",
  "NX-SWING-4H-EMA-TREND-V1": "RESEARCH_RETAINED",
  // 5 New Original & External Catalogue Strategies
  "ORIG-SWING-1D-TSMOM-VOL-TARGET-V1": "INSUFFICIENT_EVIDENCE",
  "ORIG-INTRA-4H-COMPRESSION-BREAK-V1": "RETIRED",
  "OSS-SWING-4H-BB-KC-SQUEEZE-V1": "RETIRED",
  "OSS-SWING-4H-SUPERTREND-ATR-V1": "RETIRED",
  "OSS-SWING-1D-ICHIMOKU-CLOUD-V1": "INSUFFICIENT_EVIDENCE"
};

const VALID_QUALIFICATION_STATUSES = new Set<StrategyQualificationStatus>([
  "QUALIFIED",
  "SHADOW_ONLY",
  "RESEARCH_RETAINED",
  "INSUFFICIENT_EVIDENCE",
  "RETIRED"
]);

/**
 * Resolves authoritative qualification status strictly from the frozen registry.
 * Unregistered, empty, or unrecognized strategy IDs ALWAYS fail closed to INSUFFICIENT_EVIDENCE.
 * Caller-supplied status cannot elevate or bypass registry eligibility.
 */
export function resolveAuthoritativeQualificationStatus(
  strategyId: string,
  _callerStatus: StrategyQualificationStatus,
  registryOverride?: Readonly<Record<string, StrategyQualificationStatus>>
): StrategyQualificationStatus {
  const normalizedId = typeof strategyId === "string" ? strategyId.trim() : "";
  if (!normalizedId) return "INSUFFICIENT_EVIDENCE";
  const registry = registryOverride ?? FROZEN_STRATEGY_ELIGIBILITY_REGISTRY;
  const authoritative = Object.prototype.hasOwnProperty.call(registry, normalizedId)
    ? registry[normalizedId]
    : undefined;
  if (authoritative === undefined || !VALID_QUALIFICATION_STATUSES.has(authoritative)) {
    return "INSUFFICIENT_EVIDENCE";
  }
  return authoritative;
}

export type StrategySelectionInput = {
  symbol: string;
  timeframe: "15m" | "1h" | "4h" | "1d";
  currentRegime: string;
  dataFreshnessOk: boolean;
  registryOverride?: Readonly<Record<string, StrategyQualificationStatus>>;
  candidates: ReadonlyArray<{
    signal: StrategyCandidateSignal;
    qualificationStatus: StrategyQualificationStatus;
    suitableRegimes: readonly string[];
    historicalExpectancyR: number;
    historicalOosPf: number;
    clusterCiLowerR: number;
    correlationGroup: string;
    configHash?: string;
    expectedConfigHash?: string;
    evidenceComplete?: boolean;
    evidenceStale?: boolean;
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
    const effectiveStatus = resolveAuthoritativeQualificationStatus(
      c.signal.strategyId,
      c.qualificationStatus,
      input.registryOverride
    );
    if (effectiveStatus !== "QUALIFIED") {
      rejectionReasons.push(`${c.signal.strategyId}:STATUS_${effectiveStatus}`);
      return false;
    }
    if (c.evidenceComplete === false) {
      rejectionReasons.push(`${c.signal.strategyId}:INCOMPLETE_EVIDENCE_RECORD`);
      return false;
    }
    if (c.evidenceStale === true) {
      rejectionReasons.push(`${c.signal.strategyId}:STALE_EVIDENCE`);
      return false;
    }
    if (c.configHash !== undefined && !/^[a-f0-9]{8,64}$/i.test(c.configHash.trim())) {
      rejectionReasons.push(`${c.signal.strategyId}:MALFORMED_CONFIG_HASH`);
      return false;
    }
    if (
      c.expectedConfigHash !== undefined &&
      (c.configHash ?? "").trim().toLowerCase() !== c.expectedConfigHash.trim().toLowerCase()
    ) {
      rejectionReasons.push(`${c.signal.strategyId}:CONFIG_HASH_MISMATCH`);
      return false;
    }
    if (!c.suitableRegimes.includes(input.currentRegime)) {
      rejectionReasons.push(`${c.signal.strategyId}:UNSUITABLE_REGIME_${input.currentRegime}`);
      return false;
    }
    if (
      !Number.isFinite(c.historicalExpectancyR) ||
      !Number.isFinite(c.historicalOosPf) ||
      !Number.isFinite(c.clusterCiLowerR) ||
      c.historicalExpectancyR <= 0 ||
      c.historicalOosPf < 1.15
    ) {
      rejectionReasons.push(`${c.signal.strategyId}:WEAK_OR_MISSING_HISTORICAL_EXPECTANCY`);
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
