import { and, desc, eq, sql } from "drizzle-orm";
import { db } from "./index.js";
import {
  candles,
  crossMarketRelationships,
  instruments,
  marketIntelligenceSnapshots,
  marketRegimeObservations,
  shadowCheckpoints,
  shadowJobRuns,
  shadowReports,
  shadowSignalEvaluations,
  shadowSignalTransitions
} from "./schema.js";

export async function persistMarketIntelligenceSnapshot(input: {
  snapshotId: string;
  symbol: string;
  market: string;
  provider: string;
  snapshotTimestamp: Date;
  dataQualityState: string;
  intelligenceState: string;
  aiStatus: string;
  primaryRegime: string;
  higherTimeframeBias: string;
  structuralAlignment: string;
  payload: Record<string, unknown>;
  calculationVersions: Record<string, unknown>;
}) {
  const [saved] = await db
    .insert(marketIntelligenceSnapshots)
    .values(input)
    .onConflictDoNothing({ target: marketIntelligenceSnapshots.snapshotId })
    .returning();
  return saved ?? null;
}

export async function listMarketIntelligenceSnapshots(symbol?: string, limit = 30) {
  if (symbol) {
    return db
      .select()
      .from(marketIntelligenceSnapshots)
      .where(eq(marketIntelligenceSnapshots.symbol, symbol))
      .orderBy(desc(marketIntelligenceSnapshots.snapshotTimestamp))
      .limit(limit);
  }
  return db
    .select()
    .from(marketIntelligenceSnapshots)
    .orderBy(desc(marketIntelligenceSnapshots.snapshotTimestamp))
    .limit(limit);
}

export async function listMarketRegimeObservations(symbol?: string, limit = 50) {
  if (symbol) {
    return db
      .select()
      .from(marketRegimeObservations)
      .where(eq(marketRegimeObservations.symbol, symbol))
      .orderBy(desc(marketRegimeObservations.observedAt))
      .limit(limit);
  }
  return db
    .select()
    .from(marketRegimeObservations)
    .orderBy(desc(marketRegimeObservations.observedAt))
    .limit(limit);
}

export async function listCrossMarketRelationships(limit = 50) {
  return db
    .select()
    .from(crossMarketRelationships)
    .orderBy(desc(crossMarketRelationships.observedAt))
    .limit(limit);
}

export async function persistShadowSignalEvaluation(input: {
  evaluationKey: string;
  snapshotId: string;
  symbol: string;
  timeframe: string;
  strategyKey: string;
  strategyVersion: number;
  direction: string;
  eligible: boolean;
  hardBlockers: string[];
  advisoryWarnings: string[];
  preservedLevels: Record<string, unknown>;
  explanation: Record<string, unknown>;
  evaluatedAt: Date;
  expiresAt?: Date;
  lifecycleState?: string;
  outcomeStatus?: string;
}) {
  const [saved] = await db
    .insert(shadowSignalEvaluations)
    .values(input)
    .onConflictDoNothing({ target: shadowSignalEvaluations.evaluationKey })
    .returning();
  return saved ?? null;
}

export async function listShadowSignalEvaluations(symbol?: string, limit = 50) {
  if (symbol) {
    return db
      .select()
      .from(shadowSignalEvaluations)
      .where(eq(shadowSignalEvaluations.symbol, symbol))
      .orderBy(desc(shadowSignalEvaluations.evaluatedAt))
      .limit(limit);
  }
  return db
    .select()
    .from(shadowSignalEvaluations)
    .orderBy(desc(shadowSignalEvaluations.evaluatedAt))
    .limit(limit);
}

export async function getShadowEvaluationSummary() {
  const rows = await db.select().from(shadowSignalEvaluations).orderBy(desc(shadowSignalEvaluations.evaluatedAt)).limit(500);
  const rejectionReasons: Record<string, number> = {};
  let eligible = 0;
  let rejected = 0;
  let resolvedCount = 0;
  let openCount = 0;
  let ambiguousCount = 0;
  let target1Hits = 0;
  let target2Hits = 0;
  let stopLossHits = 0;
  let invalidatedCount = 0;
  let expiredCount = 0;
  for (const row of rows) {
    if (row.eligible) eligible += 1;
    else {
      rejected += 1;
      const blockers = Array.isArray(row.hardBlockers) ? row.hardBlockers : [];
      for (const b of blockers) {
        const key = String(b);
        rejectionReasons[key] = (rejectionReasons[key] ?? 0) + 1;
      }
    }
    if (row.ambiguous) ambiguousCount += 1;
    else if (row.resolved) resolvedCount += 1;
    else openCount += 1;
    if (row.outcomeStatus === "TARGET_1_HIT") target1Hits += 1;
    else if (row.outcomeStatus === "TARGET_2_HIT") target2Hits += 1;
    else if (row.outcomeStatus === "STOP_LOSS_HIT") stopLossHits += 1;
    else if (row.outcomeStatus === "INVALIDATED") invalidatedCount += 1;
    else if (row.outcomeStatus === "EXPIRED") expiredCount += 1;
  }
  return {
    totalEvaluated: rows.length,
    eligibleCount: eligible,
    rejectedCount: rejected,
    resolvedCount,
    openCount,
    ambiguousCount,
    target1Hits,
    target2Hits,
    stopLossHits,
    invalidatedCount,
    expiredCount,
    rejectionReasons
  };
}

export async function getMarketDataQualitySummary() {
  const rows = await db
    .select({
      symbol: instruments.symbol,
      provider: instruments.provider,
      market: instruments.market,
      enabled: instruments.enabled,
      available: instruments.available,
      candleCount: sql<number>`cast(count(${candles.id}) as int)`,
      earliestOpenTime: sql<Date | null>`min(${candles.openTime})`,
      latestCloseTime: sql<Date | null>`max(${candles.closeTime})`
    })
    .from(instruments)
    .leftJoin(candles, eq(candles.instrumentId, instruments.id))
    .groupBy(instruments.id, instruments.symbol, instruments.provider, instruments.market, instruments.enabled, instruments.available)
    .orderBy(instruments.provider, instruments.symbol);

  return rows.map((r) => {
    let status = "HEALTHY";
    if (!r.enabled || !r.available) status = "DISABLED_AND_UNAVAILABLE";
    else if (r.candleCount === 0 && r.provider === "twelve_data") status = "QUOTA_PROTECTED_UNAVAILABLE";
    else if (r.candleCount === 0) status = "UNAVAILABLE";
    return { ...r, status };
  });
}

export async function recordShadowJobStart(input: { jobId: string; jobType?: string; timeframes?: string[] }) {
  const [row] = await db
    .insert(shadowJobRuns)
    .values({
      jobId: input.jobId,
      jobType: input.jobType ?? "shadow_cycle",
      status: "RUNNING",
      timeframes: input.timeframes ?? []
    })
    .onConflictDoUpdate({
      target: shadowJobRuns.jobId,
      set: { status: "RETRYING", startedAt: new Date() }
    })
    .returning();
  return row ?? null;
}

export async function recordShadowJobFinish(input: {
  jobId: string;
  status: "COMPLETED" | "PARTIAL" | "FAILED" | "CANCELLED";
  durationMs: number;
  instrumentsProcessed: number;
  instrumentsSkipped: number;
  setupsDetected: number;
  evaluationsCreated: number;
  outcomesUpdated: number;
  errorMessage?: string;
  details?: Record<string, unknown>;
}) {
  await db
    .update(shadowJobRuns)
    .set({
      status: input.status,
      finishedAt: new Date(),
      durationMs: input.durationMs,
      instrumentsProcessed: input.instrumentsProcessed,
      instrumentsSkipped: input.instrumentsSkipped,
      setupsDetected: input.setupsDetected,
      evaluationsCreated: input.evaluationsCreated,
      outcomesUpdated: input.outcomesUpdated,
      errorMessage: input.errorMessage ?? null,
      details: input.details ?? {}
    })
    .where(eq(shadowJobRuns.jobId, input.jobId));
}

export async function listShadowJobRuns(limit = 50) {
  return db.select().from(shadowJobRuns).orderBy(desc(shadowJobRuns.startedAt)).limit(limit);
}

export async function getShadowCheckpoint(symbol: string, timeframe: string) {
  const [row] = await db
    .select()
    .from(shadowCheckpoints)
    .where(and(eq(shadowCheckpoints.symbol, symbol), eq(shadowCheckpoints.timeframe, timeframe)))
    .limit(1);
  return row ?? null;
}

export async function upsertShadowCheckpoint(input: {
  symbol: string;
  timeframe: string;
  lastCandleCloseTime: Date;
  lastSnapshotId?: string;
  lastJobId?: string;
}) {
  await db
    .insert(shadowCheckpoints)
    .values({
      symbol: input.symbol,
      timeframe: input.timeframe,
      lastCandleCloseTime: input.lastCandleCloseTime,
      lastSnapshotId: input.lastSnapshotId ?? null,
      lastJobId: input.lastJobId ?? null,
      updatedAt: new Date()
    })
    .onConflictDoUpdate({
      target: [shadowCheckpoints.symbol, shadowCheckpoints.timeframe],
      set: {
        lastCandleCloseTime: input.lastCandleCloseTime,
        lastSnapshotId: input.lastSnapshotId ?? null,
        lastJobId: input.lastJobId ?? null,
        updatedAt: new Date()
      }
    });
}

export async function persistShadowTransitions(
  evaluationId: string,
  transitions: Array<{
    fromState: string | null;
    toState: string;
    timestamp: number;
    trigger: string;
    candleRef: string;
    priceEvidence: number;
    calculationVersion: string;
  }>
) {
  if (!transitions.length) return;
  await db
    .insert(shadowSignalTransitions)
    .values(
      transitions.map((t) => ({
        evaluationId,
        fromState: t.fromState,
        toState: t.toState,
        transitionTimestamp: new Date(t.timestamp),
        trigger: t.trigger,
        candleRef: t.candleRef,
        priceEvidence: String(t.priceEvidence),
        calculationVersion: t.calculationVersion
      }))
    )
    .onConflictDoNothing();
}

export async function updateShadowOutcome(input: {
  evaluationId: string;
  lifecycleState: string;
  outcomeStatus: string;
  resolved: boolean;
  ambiguous: boolean;
  exitPrice: number | null;
  exitTime: number | null;
  netReturnPct: number | null;
  netR: number | null;
  maePct: number;
  mfePct: number;
  holdingHours: number;
  lastTrackedCandleAt: Date | null;
}) {
  await db
    .update(shadowSignalEvaluations)
    .set({
      lifecycleState: input.lifecycleState,
      outcomeStatus: input.outcomeStatus,
      resolved: input.resolved,
      ambiguous: input.ambiguous,
      exitPrice: input.exitPrice !== null ? String(input.exitPrice) : null,
      exitTime: input.exitTime !== null ? new Date(input.exitTime) : null,
      netReturnPct: input.netReturnPct !== null ? String(input.netReturnPct) : null,
      netR: input.netR !== null ? String(input.netR) : null,
      maePct: String(input.maePct),
      mfePct: String(input.mfePct),
      holdingHours: String(input.holdingHours),
      lastTrackedCandleAt: input.lastTrackedCandleAt
    })
    .where(eq(shadowSignalEvaluations.id, input.evaluationId));
}

export async function listOpenShadowEvaluations(limit = 200) {
  return db
    .select()
    .from(shadowSignalEvaluations)
    .where(and(eq(shadowSignalEvaluations.resolved, false), eq(shadowSignalEvaluations.ambiguous, false)))
    .orderBy(desc(shadowSignalEvaluations.evaluatedAt))
    .limit(limit);
}

export async function getShadowLifecycleDetail(evaluationId: string) {
  const [evaluation] = await db
    .select()
    .from(shadowSignalEvaluations)
    .where(eq(shadowSignalEvaluations.id, evaluationId))
    .limit(1);
  if (!evaluation) return null;
  const transitions = await db
    .select()
    .from(shadowSignalTransitions)
    .where(eq(shadowSignalTransitions.evaluationId, evaluationId))
    .orderBy(shadowSignalTransitions.transitionTimestamp);
  return { evaluation, transitions };
}

export async function persistShadowReport(input: {
  reportKey: string;
  reportType: "daily" | "weekly";
  periodStart: Date;
  periodEnd: Date;
  calculationVersion: string;
  payload: Record<string, unknown>;
}) {
  const [saved] = await db
    .insert(shadowReports)
    .values(input)
    .onConflictDoUpdate({
      target: shadowReports.reportKey,
      set: {
        payload: input.payload,
        generatedAt: new Date()
      }
    })
    .returning();
  return saved ?? null;
}

export async function listShadowReports(reportType?: "daily" | "weekly", limit = 30) {
  if (reportType) {
    return db
      .select()
      .from(shadowReports)
      .where(eq(shadowReports.reportType, reportType))
      .orderBy(desc(shadowReports.generatedAt))
      .limit(limit);
  }
  return db.select().from(shadowReports).orderBy(desc(shadowReports.generatedAt)).limit(limit);
}
