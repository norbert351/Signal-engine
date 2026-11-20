import type { Direction } from "./index.js";
import { isValidShadowTransition, SHADOW_CALCULATION_VERSION, type ShadowLifecycleState, type ShadowOutcomeRecord, type ShadowTransitionRecord } from "./shadow-tracker.js";

export type ShadowAccountingInput = {
  id: string;
  symbol: string;
  timeframe: string;
  strategyKey: string;
  direction: Direction;
  regime: string;
  dataQualityState: string;
  eligible: boolean;
  evaluatedAt: number;
  outcome: ShadowOutcomeRecord;
};

export type ShadowPerformanceSummary = {
  calculationVersion: string;
  totalSignals: number;
  eligibleSignals: number;
  rejectedSignals: number;
  completedOutcomes: number;
  openOutcomes: number;
  ambiguousOutcomes: number;
  expiredOutcomes: number;
  invalidatedOutcomes: number;
  target1Hits: number;
  target2Hits: number;
  stopLossHits: number;
  winRatePct: number;
  grossExpectancyPct: number;
  netExpectancyPct: number;
  profitFactor: number | null;
  averageR: number | null;
  medianR: number | null;
  maxDrawdownPct: number;
  maxLosingStreak: number;
  avgHoldingHours: number;
  avgMaePct: number;
  avgMfePct: number;
  smallSampleWarning: boolean;
};

export function computeShadowPerformance(items: ShadowAccountingInput[]): ShadowPerformanceSummary {
  const ordered = [...items].sort((a, b) => a.evaluatedAt - b.evaluatedAt);
  const completed = ordered.filter((x) => x.outcome.resolved && !x.outcome.ambiguous && x.outcome.netReturnPct !== null);
  const openOutcomes = ordered.filter((x) => !x.outcome.resolved && !x.outcome.ambiguous).length;
  const ambiguousOutcomes = ordered.filter((x) => x.outcome.ambiguous).length;
  const expiredOutcomes = completed.filter((x) => x.outcome.status === "EXPIRED").length;
  const invalidatedOutcomes = completed.filter((x) => x.outcome.status === "INVALIDATED").length;
  const target1Hits = completed.filter((x) => x.outcome.status === "TARGET_1_HIT").length;
  const target2Hits = completed.filter((x) => x.outcome.status === "TARGET_2_HIT").length;
  const stopLossHits = completed.filter((x) => x.outcome.status === "STOP_LOSS_HIT").length;

  let wins = 0;
  let grossSum = 0;
  let netSum = 0;
  let grossWinSum = 0;
  let grossLossAbs = 0;
  let equity = 100;
  let peak = 100;
  let maxDrawdownPct = 0;
  let curStreak = 0;
  let maxLosingStreak = 0;
  const rValues: number[] = [];

  for (const item of completed) {
    const net = item.outcome.netReturnPct ?? 0;
    const gross = item.outcome.grossReturnPct ?? 0;
    grossSum += gross;
    netSum += net;
    if (net > 0) {
      wins += 1;
      grossWinSum += net;
      curStreak = 0;
    } else {
      grossLossAbs += Math.abs(net);
      curStreak += 1;
      if (curStreak > maxLosingStreak) maxLosingStreak = curStreak;
    }
    equity *= 1 + net / 100;
    if (equity > peak) peak = equity;
    const dd = peak > 0 ? ((peak - equity) / peak) * 100 : 0;
    if (dd > maxDrawdownPct) maxDrawdownPct = dd;
    if (item.outcome.netR !== null) rValues.push(item.outcome.netR);
  }

  rValues.sort((a, b) => a - b);
  const medianR =
    rValues.length === 0
      ? null
      : rValues.length % 2 === 1
        ? rValues[(rValues.length - 1) / 2]!
        : Number(((rValues[rValues.length / 2 - 1]! + rValues[rValues.length / 2]!) / 2).toFixed(4));

  const n = completed.length;
  return {
    calculationVersion: SHADOW_CALCULATION_VERSION,
    totalSignals: ordered.length,
    eligibleSignals: ordered.filter((x) => x.eligible).length,
    rejectedSignals: ordered.filter((x) => !x.eligible).length,
    completedOutcomes: n,
    openOutcomes,
    ambiguousOutcomes,
    expiredOutcomes,
    invalidatedOutcomes,
    target1Hits,
    target2Hits,
    stopLossHits,
    winRatePct: n > 0 ? Number(((wins / n) * 100).toFixed(2)) : 0,
    grossExpectancyPct: n > 0 ? Number((grossSum / n).toFixed(4)) : 0,
    netExpectancyPct: n > 0 ? Number((netSum / n).toFixed(4)) : 0,
    profitFactor: grossLossAbs > 0 ? Number((grossWinSum / grossLossAbs).toFixed(4)) : grossWinSum > 0 ? null : 0,
    averageR: rValues.length > 0 ? Number((rValues.reduce((s, v) => s + v, 0) / rValues.length).toFixed(4)) : null,
    medianR,
    maxDrawdownPct: Number(maxDrawdownPct.toFixed(4)),
    maxLosingStreak,
    avgHoldingHours: n > 0 ? Number((completed.reduce((s, x) => s + x.outcome.holdingHours, 0) / n).toFixed(2)) : 0,
    avgMaePct: n > 0 ? Number((completed.reduce((s, x) => s + x.outcome.maePct, 0) / n).toFixed(4)) : 0,
    avgMfePct: n > 0 ? Number((completed.reduce((s, x) => s + x.outcome.mfePct, 0) / n).toFixed(4)) : 0,
    smallSampleWarning: n < 30
  };
}

export type ShadowReconciliationDiscrepancy = {
  evaluationId: string;
  issue: string;
};

export function reconcileShadowEvaluations(
  records: Array<{
    id: string;
    lifecycleState: ShadowLifecycleState;
    resolved: boolean;
    ambiguous: boolean;
    transitions: ShadowTransitionRecord[];
  }>
): { valid: boolean; checked: number; discrepancies: ShadowReconciliationDiscrepancy[] } {
  const discrepancies: ShadowReconciliationDiscrepancy[] = [];
  for (const r of records) {
    if (!r.transitions.length) {
      discrepancies.push({ evaluationId: r.id, issue: "missing_transitions" });
      continue;
    }
    for (let i = 1; i < r.transitions.length; i++) {
      const prev = r.transitions[i - 1]!;
      const cur = r.transitions[i]!;
      if (cur.fromState !== prev.toState || !isValidShadowTransition(prev.toState, cur.toState)) {
        discrepancies.push({ evaluationId: r.id, issue: `invalid_transition:${prev.toState}->${cur.toState}` });
      }
      if (cur.timestamp < prev.timestamp) {
        discrepancies.push({ evaluationId: r.id, issue: "non_monotonic_transition_timestamp" });
      }
    }
    const lastState = r.transitions.at(-1)!.toState;
    if (lastState !== r.lifecycleState) {
      discrepancies.push({ evaluationId: r.id, issue: `state_mismatch:${lastState}!=${r.lifecycleState}` });
    }
    if (r.resolved && r.ambiguous) {
      discrepancies.push({ evaluationId: r.id, issue: "ambiguous_marked_resolved" });
    }
  }
  return { valid: discrepancies.length === 0, checked: records.length, discrepancies };
}

export function buildShadowPeriodReport(input: {
  reportType: "daily" | "weekly";
  periodStartIso: string;
  periodEndIso: string;
  items: ShadowAccountingInput[];
  instrumentsEvaluated: number;
  instrumentsSkipped: number;
  staleInstruments: string[];
  rejectionReasons: Record<string, number>;
}) {
  const performance = computeShadowPerformance(input.items);
  const warnings: string[] = [];
  if (performance.smallSampleWarning) warnings.push(`Insufficient completed sample size (${performance.completedOutcomes} < 30)`);
  if (input.staleInstruments.length > 0) warnings.push(`Unavailable/stale instruments: ${input.staleInstruments.join(", ")}`);
  if (performance.ambiguousOutcomes > 0) warnings.push(`${performance.ambiguousOutcomes} ambiguous intrabar outcomes excluded from win/loss stats`);

  return {
    reportType: input.reportType,
    periodStartIso: input.periodStartIso,
    periodEndIso: input.periodEndIso,
    generatedAtIso: new Date().toISOString(),
    calculationVersion: SHADOW_CALCULATION_VERSION,
    marketCoverage: {
      instrumentsEvaluated: input.instrumentsEvaluated,
      instrumentsSkipped: input.instrumentsSkipped,
      staleInstruments: input.staleInstruments
    },
    signalActivity: {
      totalEvaluated: performance.totalSignals,
      eligibleSignals: performance.eligibleSignals,
      rejectedSignals: performance.rejectedSignals,
      rejectionReasons: input.rejectionReasons
    },
    shadowOutcomes: {
      completed: performance.completedOutcomes,
      open: performance.openOutcomes,
      ambiguous: performance.ambiguousOutcomes,
      target1Hits: performance.target1Hits,
      target2Hits: performance.target2Hits,
      stopLossHits: performance.stopLossHits,
      invalidated: performance.invalidatedOutcomes,
      expired: performance.expiredOutcomes
    },
    performance,
    researchWarnings: warnings
  };
}
