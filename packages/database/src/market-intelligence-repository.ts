import { desc, eq, sql } from "drizzle-orm";
import { db } from "./index.js";
import {
  candles,
  crossMarketRelationships,
  instruments,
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

export async function getShadowEvaluationSummary() {
  const rows = await db.select().from(shadowSignalEvaluations).orderBy(desc(shadowSignalEvaluations.evaluatedAt)).limit(500);
  const rejectionReasons: Record<string, number> = {};
  let eligible = 0;
  let rejected = 0;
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
  }
  return {
    totalEvaluated: rows.length,
    eligibleCount: eligible,
    rejectedCount: rejected,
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
