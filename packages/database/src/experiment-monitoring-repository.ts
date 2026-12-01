import { desc, eq } from "drizzle-orm";
import { db } from "./index.js";
import {
  researchExperimentAssessments,
  researchMonitoringDailyReports,
  researchMonitoringRuns
} from "./schema.js";

export async function insertMonitoringRunIdempotentDb(input: {
  runKey: string;
  monitoringVersion: string;
  triggerSource: string;
  overallStatus: string;
  experimentsChecked: number;
  healthyCount: number;
  reviewRequiredCount: number;
  summary: Record<string, unknown>;
  assessments: Array<{
    experimentId: string;
    registrationId: string | null;
    expectedConfigHash: string;
    observedConfigHash: string | null;
    experimentState: string;
    operationalStatus: string;
    evidenceQualityStatus: string;
    uniqueObservationDays: number;
    snapshotCount: number;
    acceptedSignals: number;
    rejectedSignals: number;
    resolvedOutcomes: number;
    unresolvedOutcomes: number;
    dimensions: Record<string, unknown>;
    findings: string[];
    warningCodes: string[];
  }>;
}) {
  return db.transaction(async (tx) => {
    const [run] = await tx
      .insert(researchMonitoringRuns)
      .values({
        runKey: input.runKey,
        monitoringVersion: input.monitoringVersion,
        triggerSource: input.triggerSource,
        overallStatus: input.overallStatus,
        experimentsChecked: input.experimentsChecked,
        healthyCount: input.healthyCount,
        reviewRequiredCount: input.reviewRequiredCount,
        summary: input.summary
      })
      .onConflictDoNothing({ target: researchMonitoringRuns.runKey })
      .returning();

    if (!run) {
      const [existing] = await tx
        .select({ id: researchMonitoringRuns.id, runKey: researchMonitoringRuns.runKey })
        .from(researchMonitoringRuns)
        .where(eq(researchMonitoringRuns.runKey, input.runKey))
        .limit(1);
      return {
        inserted: false as const,
        reason: existing ? ("IDEMPOTENT_DUPLICATE" as const) : ("PERSISTENCE_FAILURE" as const),
        runId: existing?.id ?? null,
        existingRunId: existing?.id ?? null,
        runKey: input.runKey
      };
    }

    for (const a of input.assessments) {
      await tx
        .insert(researchExperimentAssessments)
        .values({
          runId: run.id,
          ...a
        })
        .onConflictDoNothing({
          target: [researchExperimentAssessments.runId, researchExperimentAssessments.experimentId]
        });
    }

    return {
      inserted: true as const,
      reason: "INSERTED" as const,
      runId: run.id,
      existingRunId: run.id,
      runKey: run.runKey
    };
  });
}

export async function upsertMonitoringDailyReportDb(input: {
  reportDateUtc: string;
  monitoringVersion: string;
  overallStatus: string;
  reportText: string;
  reportPayload: Record<string, unknown>;
}) {
  const [row] = await db
    .insert(researchMonitoringDailyReports)
    .values(input)
    .onConflictDoUpdate({
      target: researchMonitoringDailyReports.reportDateUtc,
      set: {
        monitoringVersion: input.monitoringVersion,
        overallStatus: input.overallStatus,
        reportText: input.reportText,
        reportPayload: input.reportPayload
      }
    })
    .returning();
  return row;
}

export async function listMonitoringRunsDb(limit = 30) {
  return db
    .select()
    .from(researchMonitoringRuns)
    .orderBy(desc(researchMonitoringRuns.createdAt))
    .limit(limit);
}

export async function listExperimentAssessmentsDb(experimentId: string, limit = 60) {
  return db
    .select()
    .from(researchExperimentAssessments)
    .where(eq(researchExperimentAssessments.experimentId, experimentId))
    .orderBy(desc(researchExperimentAssessments.assessedAt))
    .limit(limit);
}

export async function listMonitoringDailyReportsDb(limit = 30) {
  return db
    .select()
    .from(researchMonitoringDailyReports)
    .orderBy(desc(researchMonitoringDailyReports.reportDateUtc))
    .limit(limit);
}
