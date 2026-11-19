import { desc, eq } from "drizzle-orm";
import { db } from "./index.js";
import {
  agentEvaluationRuns,
  researchHypotheses,
  researchPromotionDecisions,
  researchValidationRuns
} from "./schema.js";

export async function upsertResearchHypothesis(input: {
  hypothesisId: string;
  candidateName: string;
  strategyKey: string;
  researchFamily: string;
  sourceReferences: string[];
  sourcePageRefs: string[];
  specification: Record<string, unknown>;
  implementationVersion: string;
}) {
  const [row] = await db
    .insert(researchHypotheses)
    .values({
      ...input,
      updatedAt: new Date()
    })
    .onConflictDoUpdate({
      target: researchHypotheses.hypothesisId,
      set: {
        candidateName: input.candidateName,
        strategyKey: input.strategyKey,
        researchFamily: input.researchFamily,
        sourceReferences: input.sourceReferences,
        sourcePageRefs: input.sourcePageRefs,
        specification: input.specification,
        implementationVersion: input.implementationVersion,
        updatedAt: new Date()
      }
    })
    .returning();
  return row;
}

export async function listResearchHypothesesDb() {
  return db.select().from(researchHypotheses).orderBy(researchHypotheses.hypothesisId);
}

export async function persistResearchValidationRun(input: {
  hypothesisId: string;
  datasetVersion: string;
  costModelVersion: string;
  overallMetrics: Record<string, unknown>;
  oosMetrics: Record<string, unknown>;
  walkForwardResults: unknown[];
  costSensitivity: Record<string, unknown>;
  parameterSensitivity: Record<string, unknown>;
  baselineComparisons: Record<string, unknown>;
  failureReasons: string[];
}) {
  const [row] = await db.insert(researchValidationRuns).values(input).returning();
  return row;
}

export async function listResearchValidationRunsDb(hypothesisId?: string, limit = 30) {
  const query = db.select().from(researchValidationRuns);
  if (hypothesisId) {
    return query
      .where(eq(researchValidationRuns.hypothesisId, hypothesisId))
      .orderBy(desc(researchValidationRuns.createdAt))
      .limit(limit);
  }
  return query.orderBy(desc(researchValidationRuns.createdAt)).limit(limit);
}

export async function persistAgentEvaluationRun(input: {
  datasetVersion: string;
  topK: number;
  totalCases: number;
  passedCases: number;
  failedCases: number;
  metrics: Record<string, unknown>;
  caseResults: unknown[];
}) {
  const [row] = await db.insert(agentEvaluationRuns).values(input).returning();
  return row;
}

export async function listAgentEvaluationRunsDb(limit = 20) {
  return db.select().from(agentEvaluationRuns).orderBy(desc(agentEvaluationRuns.createdAt)).limit(limit);
}

export async function persistPromotionDecision(input: {
  candidateId: string;
  strategyKey: string;
  promotionState: string;
  decision: string;
  compositeScore: string;
  datasetVersion: string;
  costModelVersion: string;
  candidateVersion: string;
  thresholds: Record<string, unknown>;
  checks: unknown[];
  failedChecks: string[];
  missingEvidence: string[];
  dimensions: Record<string, unknown>;
  explanation: string;
  reviewerStatus?: string;
}) {
  const [row] = await db
    .insert(researchPromotionDecisions)
    .values({
      ...input,
      reviewerStatus: input.reviewerStatus ?? "automated_gate_only"
    })
    .returning();
  return row;
}

export async function listPromotionDecisionsDb(limit = 50) {
  return db
    .select()
    .from(researchPromotionDecisions)
    .orderBy(desc(researchPromotionDecisions.createdAt))
    .limit(limit);
}
