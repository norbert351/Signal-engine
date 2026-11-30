import { and, desc, eq } from "drizzle-orm";
import { db } from "./index.js";
import {
  researchForwardAuditLogs,
  researchForwardDailySnapshots,
  researchForwardExperiments,
  researchForwardSignals
} from "./schema.js";

export async function listForwardExperimentsDb(limit = 20) {
  return db.select().from(researchForwardExperiments).orderBy(desc(researchForwardExperiments.createdAt)).limit(limit);
}

export async function getForwardExperimentDb(experimentId: string) {
  const rows = await db
    .select()
    .from(researchForwardExperiments)
    .where(eq(researchForwardExperiments.experimentId, experimentId))
    .limit(1);
  return rows[0] ?? null;
}

export async function listForwardSignalsDb(experimentId: string, limit = 200) {
  return db
    .select()
    .from(researchForwardSignals)
    .where(eq(researchForwardSignals.researchExperimentId, experimentId))
    .orderBy(desc(researchForwardSignals.evaluationTimestamp))
    .limit(limit);
}

export async function listForwardAuditLogsDb(experimentId: string, limit = 100) {
  return db
    .select()
    .from(researchForwardAuditLogs)
    .where(eq(researchForwardAuditLogs.researchExperimentId, experimentId))
    .orderBy(desc(researchForwardAuditLogs.createdAt))
    .limit(limit);
}

export async function upsertForwardExperimentDb(input: typeof researchForwardExperiments.$inferInsert) {
  const [row] = await db
    .insert(researchForwardExperiments)
    .values(input)
    .onConflictDoUpdate({
      target: researchForwardExperiments.experimentId,
      set: {
        state: input.state,
        startedAt: input.startedAt,
        pausedAt: input.pausedAt,
        lastIngestionAt: input.lastIngestionAt,
        lastEvaluationAt: input.lastEvaluationAt,
        lastOutcomeAt: input.lastOutcomeAt,
        lastReconciliationAt: input.lastReconciliationAt,
        checkpoint: input.checkpoint,
        updatedAt: new Date()
      }
    })
    .returning();
  return row;
}

export async function insertForwardSignalIdempotentDb(input: typeof researchForwardSignals.$inferInsert) {
  const [row] = await db
    .insert(researchForwardSignals)
    .values(input)
    .onConflictDoNothing({ target: researchForwardSignals.signalKey })
    .returning();
  return row ?? null;
}

export async function appendForwardAuditLogDb(input: typeof researchForwardAuditLogs.$inferInsert) {
  const [row] = await db.insert(researchForwardAuditLogs).values(input).returning();
  return row;
}

export async function listPendingForwardSignalsDb(experimentId: string, limit = 200) {
  return db
    .select()
    .from(researchForwardSignals)
    .where(
      and(
        eq(researchForwardSignals.researchExperimentId, experimentId),
        eq(researchForwardSignals.outcomeStatus, "PENDING_OUTCOME")
      )
    )
    .orderBy(researchForwardSignals.evaluationTimestamp)
    .limit(limit);
}

export async function updateForwardSignalOutcomeDb(input: {
  signalKey: string;
  outcomeStatus: string;
  realizedNetR: string | null;
  outcomeResolutionTimestamp: Date | null;
  reconciliationStatus: string;
  metadata?: Record<string, unknown>;
}) {
  const [row] = await db
    .update(researchForwardSignals)
    .set({
      outcomeStatus: input.outcomeStatus,
      realizedNetR: input.realizedNetR,
      outcomeResolutionTimestamp: input.outcomeResolutionTimestamp,
      reconciliationStatus: input.reconciliationStatus,
      ...(input.metadata ? { metadata: input.metadata } : {})
    })
    .where(
      and(
        eq(researchForwardSignals.signalKey, input.signalKey),
        eq(researchForwardSignals.outcomeStatus, "PENDING_OUTCOME")
      )
    )
    .returning();
  return row ?? null;
}

export async function insertForwardDailySnapshotIdempotentDb(input: typeof researchForwardDailySnapshots.$inferInsert) {
  const rows = await db
    .insert(researchForwardDailySnapshots)
    .values(input)
    .onConflictDoNothing({
      target: [researchForwardDailySnapshots.researchExperimentId, researchForwardDailySnapshots.snapshotDateUtc]
    })
    .returning();
  return rows[0] ?? null;
}

export async function listForwardDailySnapshotsDb(experimentId: string, limit = 180) {
  return db
    .select()
    .from(researchForwardDailySnapshots)
    .where(eq(researchForwardDailySnapshots.researchExperimentId, experimentId))
    .orderBy(desc(researchForwardDailySnapshots.snapshotDateUtc))
    .limit(limit);
}
