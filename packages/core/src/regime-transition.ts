import { deterministicHexHash } from "./news-intelligence.js";
import type { MarketRegimeSnapshotV2, RegimeTrendState, RegimeVolatilityState } from "./regime-engine-v2.js";

export const REGIME_TRANSITION_VERSION = "regime-transition-v1" as const;

export type RegimeTransitionSeverity = "LOW" | "MODERATE" | "HIGH";

export type CausalRegimeTransition = {
  transitionId: string;
  transitionVersion: typeof REGIME_TRANSITION_VERSION;
  symbol: string;
  timeframe: string;
  previousTrendState: RegimeTrendState;
  newTrendState: RegimeTrendState;
  previousVolatilityState: RegimeVolatilityState;
  newVolatilityState: RegimeVolatilityState;
  transitionLabel: string;
  detectionTimestamp: number;
  confirmationTimestamp: number;
  previousStateDurationHours: number;
  severity: RegimeTransitionSeverity;
  featureSnapshotHash: string;
};

const VOL_RANK: Record<RegimeVolatilityState, number> = {
  VERY_LOW: 1,
  LOW: 2,
  NORMAL: 3,
  HIGH: 4,
  EXTREME: 5
};

export function classifyTransitionLabel(
  prev: MarketRegimeSnapshotV2,
  curr: MarketRegimeSnapshotV2
): { label: string; severity: RegimeTransitionSeverity } {
  const prevVol = VOL_RANK[prev.volatilityState];
  const currVol = VOL_RANK[curr.volatilityState];

  if (currVol >= 4 && prevVol <= 3) {
    return {
      label: curr.volatilityState === "EXTREME" ? "VOL_SPIKE_TO_EXTREME" : "VOL_EXPANSION_TO_HIGH",
      severity: curr.volatilityState === "EXTREME" ? "HIGH" : "MODERATE"
    };
  }
  if (prevVol >= 4 && currVol <= 3) {
    return { label: "VOL_NORMALIZATION_AFTER_SHOCK", severity: "MODERATE" };
  }
  if (prev.trendState !== curr.trendState) {
    if (
      (prev.trendState === "STRONG_DOWNTREND" || prev.trendState === "WEAK_DOWNTREND") &&
      curr.trendState === "RANGING"
    ) {
      return { label: "DOWNTREND_TO_RANGE", severity: "MODERATE" };
    }
    if (prev.trendState === "RANGING" && (curr.trendState.includes("UPTREND") || curr.trendState.includes("DOWNTREND"))) {
      return { label: "RANGE_TO_DIRECTIONAL", severity: "MODERATE" };
    }
    return { label: `TREND_${prev.trendState}_TO_${curr.trendState}`, severity: "LOW" };
  }
  return { label: `VOL_${prev.volatilityState}_TO_${curr.volatilityState}`, severity: "LOW" };
}

/**
 * Detect causal regime transitions from an ordered sequence of MarketRegimeSnapshotV2.
 * Purely causal: only compares snapshot[i-1] -> snapshot[i], never uses future snapshots.
 */
export function detectCausalRegimeTransitions(snapshots: MarketRegimeSnapshotV2[]): CausalRegimeTransition[] {
  if (snapshots.length < 2) return [];
  const ordered = [...snapshots].sort((a, b) => a.evaluationTimestamp - b.evaluationTimestamp);
  const transitions: CausalRegimeTransition[] = [];
  let stateEnteredAt = ordered[0]!.evaluationTimestamp;

  for (let i = 1; i < ordered.length; i++) {
    const prev = ordered[i - 1]!;
    const curr = ordered[i]!;
    const changed =
      prev.trendState !== curr.trendState ||
      prev.volatilityState !== curr.volatilityState ||
      prev.structureState !== curr.structureState;
    if (!changed) continue;

    const { label, severity } = classifyTransitionLabel(prev, curr);
    const durationHours = Number(Math.max(0, (curr.evaluationTimestamp - stateEnteredAt) / 3_600_000).toFixed(2));
    stateEnteredAt = curr.evaluationTimestamp;

    const featureSnapshotHash = deterministicHexHash(
      JSON.stringify({
        symbol: curr.instrument,
        timeframe: curr.timeframe,
        ts: curr.evaluationTimestamp,
        prevTrend: prev.trendState,
        newTrend: curr.trendState,
        prevVol: prev.volatilityState,
        newVol: curr.volatilityState,
        indicators: curr.indicators
      })
    ).slice(0, 24);

    const transitionId = `rtr_${deterministicHexHash(
      `${REGIME_TRANSITION_VERSION}|${curr.instrument}|${curr.timeframe}|${curr.evaluationTimestamp}|${label}`
    ).slice(0, 20)}`;

    transitions.push({
      transitionId,
      transitionVersion: REGIME_TRANSITION_VERSION,
      symbol: curr.instrument,
      timeframe: curr.timeframe,
      previousTrendState: prev.trendState,
      newTrendState: curr.trendState,
      previousVolatilityState: prev.volatilityState,
      newVolatilityState: curr.volatilityState,
      transitionLabel: label,
      detectionTimestamp: curr.evaluationTimestamp,
      confirmationTimestamp: curr.evaluationTimestamp,
      previousStateDurationHours: durationHours,
      severity,
      featureSnapshotHash
    });
  }

  return transitions;
}
