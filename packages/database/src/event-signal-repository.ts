import { desc, eq, sql } from "drizzle-orm";
import { db } from "./index.js";
import {
  marketEventClusters,
  marketEvents,
  marketEventTransitions,
  strategyEvaluationRegistry,
  strategyRejections,
  strategySignals,
  strategySignalTransitions
} from "./schema.js";

export async function upsertCanonicalMarketEvent(input: {
  eventKey: string;
  instrument: string;
  provider: string;
  eventType: string;
  direction: string;
  timeframe: string;
  originTimestamp: Date;
  confirmationTimestamp: Date;
  expiresAtTimestamp: Date;
  referencePrice: string;
  structuralLevel: string;
  parentEventKey?: string | null;
  detectionVersion: string;
  state: string;
  eventMetadata?: Record<string, unknown>;
}) {
  return db.transaction(async (tx) => {
    const [inserted] = await tx
      .insert(marketEvents)
      .values({
        eventKey: input.eventKey,
        instrument: input.instrument,
        provider: input.provider,
        eventType: input.eventType,
        direction: input.direction,
        timeframe: input.timeframe,
        originTimestamp: input.originTimestamp,
        confirmationTimestamp: input.confirmationTimestamp,
        expiresAtTimestamp: input.expiresAtTimestamp,
        referencePrice: input.referencePrice,
        structuralLevel: input.structuralLevel,
        parentEventKey: input.parentEventKey ?? null,
        detectionVersion: input.detectionVersion,
        state: input.state,
        eventMetadata: input.eventMetadata ?? {}
      })
      .onConflictDoNothing({ target: marketEvents.eventKey })
      .returning();

    if (inserted) {
      await tx
        .insert(marketEventTransitions)
        .values({
          eventId: inserted.id,
          eventKey: inserted.eventKey,
          fromState: null,
          toState: inserted.state,
          transitionTimestamp: input.confirmationTimestamp,
          reason: "canonical_event_registered"
        })
        .onConflictDoNothing();
      return { event: inserted, isDuplicate: false };
    }

    const [existing] = await tx.select().from(marketEvents).where(eq(marketEvents.eventKey, input.eventKey)).limit(1);
    return { event: existing!, isDuplicate: true };
  });
}

export async function transitionCanonicalMarketEventDb(input: {
  eventKey: string;
  fromState: string;
  toState: string;
  timestamp: Date;
  reason: string;
  candleRef?: string;
}) {
  return db.transaction(async (tx) => {
    const [existing] = await tx.select().from(marketEvents).where(eq(marketEvents.eventKey, input.eventKey)).limit(1);
    if (!existing) return null;
    if (existing.state !== input.fromState) return existing;

    const [updated] = await tx
      .update(marketEvents)
      .set({ state: input.toState, updatedAt: new Date() })
      .where(eq(marketEvents.id, existing.id))
      .returning();

    await tx
      .insert(marketEventTransitions)
      .values({
        eventId: existing.id,
        eventKey: existing.eventKey,
        fromState: input.fromState,
        toState: input.toState,
        transitionTimestamp: input.timestamp,
        reason: input.reason,
        candleRef: input.candleRef ?? null
      })
      .onConflictDoNothing();

    return updated ?? existing;
  });
}

export async function persistStrategySignalDb(input: {
  signalKey: string;
  eventId: string;
  eventKey: string;
  strategyId: string;
  strategyVersion: number;
  configHash: string;
  instrument: string;
  provider: string;
  timeframe: string;
  direction: string;
  status: string;
  entryPrice: string;
  stopLoss: string;
  targets: number[];
  evaluatedAt: Date;
  expiresAt: Date;
  metadata?: Record<string, unknown>;
}) {
  return db.transaction(async (tx) => {
    const [inserted] = await tx
      .insert(strategySignals)
      .values({
        signalKey: input.signalKey,
        eventId: input.eventId,
        eventKey: input.eventKey,
        strategyId: input.strategyId,
        strategyVersion: input.strategyVersion,
        configHash: input.configHash,
        instrument: input.instrument,
        provider: input.provider,
        timeframe: input.timeframe,
        direction: input.direction,
        status: input.status,
        entryPrice: input.entryPrice,
        stopLoss: input.stopLoss,
        targets: input.targets,
        evaluatedAt: input.evaluatedAt,
        expiresAt: input.expiresAt,
        metadata: input.metadata ?? {}
      })
      .onConflictDoNothing()
      .returning();

    if (inserted) {
      await tx
        .insert(strategySignalTransitions)
        .values({
          signalId: inserted.id,
          signalKey: inserted.signalKey,
          fromState: null,
          toState: inserted.status,
          transitionTimestamp: input.evaluatedAt,
          reason: "signal_created_from_canonical_event"
        })
        .onConflictDoNothing();
      return { signal: inserted, isDuplicate: false };
    }

    const [existing] = await tx.select().from(strategySignals).where(eq(strategySignals.signalKey, input.signalKey)).limit(1);
    return { signal: existing ?? null, isDuplicate: true };
  });
}

export async function persistStrategyRejectionDb(input: {
  rejectionKey: string;
  eventKey?: string | null;
  strategyId: string;
  strategyVersion: number;
  instrument: string;
  timeframe: string;
  direction?: string | null;
  rejectionCode: string;
  stage: string;
  reason: string;
  evaluatedAt: Date;
}) {
  const [saved] = await db
    .insert(strategyRejections)
    .values({
      rejectionKey: input.rejectionKey,
      eventKey: input.eventKey ?? null,
      strategyId: input.strategyId,
      strategyVersion: input.strategyVersion,
      instrument: input.instrument,
      timeframe: input.timeframe,
      direction: input.direction ?? null,
      rejectionCode: input.rejectionCode,
      stage: input.stage,
      reason: input.reason,
      evaluatedAt: input.evaluatedAt
    })
    .onConflictDoNothing({ target: strategyRejections.rejectionKey })
    .returning();
  return saved ?? null;
}

export async function persistMarketEventClusterDb(input: {
  clusterKey: string;
  clusterVersion: string;
  detectionTimestamp: Date;
  windowMs: number;
  timeframe: string;
  dominantDirection: string;
  leadInstrument?: string | null;
  memberEventKeys: string[];
  memberInstruments: string[];
  directionalAlignmentPct: string;
  avgBtcCorrelation?: string | null;
  evidenceStrength: number;
  notes: string[];
}) {
  const [saved] = await db
    .insert(marketEventClusters)
    .values({
      clusterKey: input.clusterKey,
      clusterVersion: input.clusterVersion,
      detectionTimestamp: input.detectionTimestamp,
      windowMs: input.windowMs,
      timeframe: input.timeframe,
      dominantDirection: input.dominantDirection,
      leadInstrument: input.leadInstrument ?? null,
      memberEventKeys: input.memberEventKeys,
      memberInstruments: input.memberInstruments,
      directionalAlignmentPct: input.directionalAlignmentPct,
      avgBtcCorrelation: input.avgBtcCorrelation ?? null,
      evidenceStrength: input.evidenceStrength,
      notes: input.notes
    })
    .onConflictDoNothing({ target: marketEventClusters.clusterKey })
    .returning();
  return saved ?? null;
}

export async function syncStrategyEvaluationRegistryDb(
  entries: Array<{
    strategyId: string;
    strategyVersion: number;
    configHash: string;
    isResearchOnly: boolean;
    applicableInstruments: string[];
    applicableTimeframes: string[];
    requiredEventTypes: string[];
    requiredDataFields: string[];
    requiredIntelligenceContext: string[];
    riskConstraints: Record<string, unknown>;
    reentryPolicy: Record<string, unknown>;
    validationVersion: string;
  }>
) {
  for (const e of entries) {
    await db
      .insert(strategyEvaluationRegistry)
      .values({
        ...e,
        enabled: false,
        approved: false
      })
      .onConflictDoUpdate({
        target: strategyEvaluationRegistry.strategyId,
        set: {
          strategyVersion: e.strategyVersion,
          configHash: e.configHash,
          isResearchOnly: e.isResearchOnly,
          applicableInstruments: e.applicableInstruments,
          applicableTimeframes: e.applicableTimeframes,
          requiredEventTypes: e.requiredEventTypes,
          requiredDataFields: e.requiredDataFields,
          requiredIntelligenceContext: e.requiredIntelligenceContext,
          riskConstraints: e.riskConstraints,
          reentryPolicy: e.reentryPolicy,
          validationVersion: e.validationVersion,
          enabled: false,
          approved: false,
          updatedAt: new Date()
        }
      });
  }
}

export async function listMarketEventsDb(instrument?: string, limit = 100) {
  if (instrument) {
    return db
      .select()
      .from(marketEvents)
      .where(eq(marketEvents.instrument, instrument))
      .orderBy(desc(marketEvents.confirmationTimestamp))
      .limit(limit);
  }
  return db.select().from(marketEvents).orderBy(desc(marketEvents.confirmationTimestamp)).limit(limit);
}

export async function getMarketEventByIdOrKeyDb(idOrKey: string) {
  const [ev] = await db
    .select()
    .from(marketEvents)
    .where(sql`${marketEvents.eventKey} = ${idOrKey} OR ${marketEvents.id}::text = ${idOrKey}`)
    .limit(1);
  if (!ev) return null;
  const transitions = await db
    .select()
    .from(marketEventTransitions)
    .where(eq(marketEventTransitions.eventId, ev.id))
    .orderBy(marketEventTransitions.transitionTimestamp);
  return { event: ev, transitions };
}

export async function listMarketEventClustersDb(limit = 50) {
  return db.select().from(marketEventClusters).orderBy(desc(marketEventClusters.detectionTimestamp)).limit(limit);
}

export async function listStrategySignalsDb(strategyId?: string, limit = 100) {
  if (strategyId) {
    return db
      .select()
      .from(strategySignals)
      .where(eq(strategySignals.strategyId, strategyId))
      .orderBy(desc(strategySignals.evaluatedAt))
      .limit(limit);
  }
  return db.select().from(strategySignals).orderBy(desc(strategySignals.evaluatedAt)).limit(limit);
}

export async function getStrategySignalByIdOrKeyDb(idOrKey: string) {
  const [sig] = await db
    .select()
    .from(strategySignals)
    .where(sql`${strategySignals.signalKey} = ${idOrKey} OR ${strategySignals.id}::text = ${idOrKey}`)
    .limit(1);
  if (!sig) return null;
  const transitions = await db
    .select()
    .from(strategySignalTransitions)
    .where(eq(strategySignalTransitions.signalId, sig.id))
    .orderBy(strategySignalTransitions.transitionTimestamp);
  return { signal: sig, transitions };
}

export async function listStrategyRejectionsDb(limit = 100) {
  return db.select().from(strategyRejections).orderBy(desc(strategyRejections.evaluatedAt)).limit(limit);
}

export async function listStrategyRegistryDb() {
  return db.select().from(strategyEvaluationRegistry).orderBy(strategyEvaluationRegistry.strategyId);
}

export async function getEventDeduplicationStatsDb() {
  const [evCount] = await db.select({ count: sql<number>`count(*)::int` }).from(marketEvents);
  const [sigCount] = await db.select({ count: sql<number>`count(*)::int` }).from(strategySignals);
  const rejByCode = await db
    .select({
      rejectionCode: strategyRejections.rejectionCode,
      count: sql<number>`count(*)::int`
    })
    .from(strategyRejections)
    .groupBy(strategyRejections.rejectionCode);
  return {
    canonicalEvents: evCount?.count ?? 0,
    strategySignals: sigCount?.count ?? 0,
    rejectionsByCode: rejByCode
  };
}
