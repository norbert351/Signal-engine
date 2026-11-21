import { desc, eq } from "drizzle-orm";
import { db } from "./index.js";
import {
  dependenceAnalysisResults,
  forwardShadowQualificationReports,
  historicalDatasetVersions,
  robustnessExperimentFolds,
  robustnessExperiments
} from "./schema.js";

export async function listHistoricalDatasetVersionsDb() {
  return db.select().from(historicalDatasetVersions).orderBy(desc(historicalDatasetVersions.createdAt));
}

export async function listRobustnessExperimentsDb(limit = 50) {
  return db.select().from(robustnessExperiments).orderBy(desc(robustnessExperiments.createdAt)).limit(limit);
}

export async function listRobustnessExperimentFoldsDb(experimentId?: string, limit = 100) {
  const q = db.select().from(robustnessExperimentFolds);
  if (experimentId) {
    return q.where(eq(robustnessExperimentFolds.experimentId, experimentId)).orderBy(robustnessExperimentFolds.foldIndex).limit(limit);
  }
  return q.orderBy(desc(robustnessExperimentFolds.createdAt)).limit(limit);
}

export async function listDependenceAnalysisResultsDb(limit = 50) {
  return db.select().from(dependenceAnalysisResults).orderBy(desc(dependenceAnalysisResults.createdAt)).limit(limit);
}

export async function listForwardShadowQualificationReportsDb(limit = 30) {
  return db.select().from(forwardShadowQualificationReports).orderBy(desc(forwardShadowQualificationReports.periodEnd)).limit(limit);
}
