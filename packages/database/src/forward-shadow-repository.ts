import { desc, eq } from "drizzle-orm";
import { db } from "./index.js";
import {
  researchForwardAuditLogs,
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
