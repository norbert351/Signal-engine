import { desc, eq } from "drizzle-orm";
import { db } from "./index.js";
import {
  crossMarketRelationships,
  marketIntelligenceSnapshots,
  marketRegimeObservations,
  shadowSignalEvaluations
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
