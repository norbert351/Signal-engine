import { desc, eq } from "drizzle-orm";
import { db } from "./index.js";
import {
  marketRegimeObservations,
  marketRegimeTransitions,
  specializationExperimentResults,
  specializationExperiments,
  strategyRegimeEvaluations
} from "./schema.js";

export async function listMarketRegimeObservationsDb(instrument?: string, limit = 100) {
  const q = db.select().from(marketRegimeObservations);
  if (instrument) {
    return q.where(eq(marketRegimeObservations.symbol, instrument)).orderBy(desc(marketRegimeObservations.observedAt)).limit(limit);
  }
  return q.orderBy(desc(marketRegimeObservations.observedAt)).limit(limit);
}

export async function upsertMarketRegimeTransition(input: {
  transitionKey: string;
  instrument: string;
  timeframe: string;
  dimension: string;
  fromState: string;
  toState: string;
  durationInPriorBars: number;
  transitionTimestamp: Date;
  regimeVersion?: string;
}) {
  const [row] = await db
    .insert(marketRegimeTransitions)
    .values({ ...input, regimeVersion: input.regimeVersion ?? "regime-v2" })
    .onConflictDoNothing({ target: marketRegimeTransitions.transitionKey })
    .returning();
  return row ?? null;
}

export async function listMarketRegimeTransitionsDb(instrument?: string, limit = 100) {
  const q = db.select().from(marketRegimeTransitions);
  if (instrument) {
    return q.where(eq(marketRegimeTransitions.instrument, instrument)).orderBy(desc(marketRegimeTransitions.transitionTimestamp)).limit(limit);
  }
  return q.orderBy(desc(marketRegimeTransitions.transitionTimestamp)).limit(limit);
}

export async function listStrategyRegimeEvaluationsDb(strategyId?: string, limit = 100) {
  const q = db.select().from(strategyRegimeEvaluations);
  if (strategyId) {
    return q.where(eq(strategyRegimeEvaluations.strategyId, strategyId)).orderBy(desc(strategyRegimeEvaluations.createdAt)).limit(limit);
  }
  return q.orderBy(desc(strategyRegimeEvaluations.createdAt)).limit(limit);
}

export async function listSpecializationExperimentsDb(limit = 50) {
  return db.select().from(specializationExperiments).orderBy(desc(specializationExperiments.createdAt)).limit(limit);
}

export async function listSpecializationExperimentResultsDb(experimentId?: string, limit = 100) {
  const q = db.select().from(specializationExperimentResults);
  if (experimentId) {
    return q.where(eq(specializationExperimentResults.experimentId, experimentId)).orderBy(desc(specializationExperimentResults.createdAt)).limit(limit);
  }
  return q.orderBy(desc(specializationExperimentResults.createdAt)).limit(limit);
}
