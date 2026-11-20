import { desc, eq } from "drizzle-orm";
import { db } from "./index.js";
import {
  drawdownEvents,
  hypotheticalPositions,
  portfolioEquitySnapshots,
  riskAssessments,
  riskModelVersions,
  strategyRiskDiagnostics,
  tradeExcursions
} from "./schema.js";

export async function upsertRiskModelVersion(input: {
  version: string;
  configHash: string;
  specification: Record<string, unknown>;
}) {
  const [row] = await db
    .insert(riskModelVersions)
    .values(input)
    .onConflictDoUpdate({
      target: riskModelVersions.version,
      set: { configHash: input.configHash, specification: input.specification }
    })
    .returning();
  return row;
}

export async function listRiskModelVersionsDb() {
  return db.select().from(riskModelVersions).orderBy(desc(riskModelVersions.createdAt));
}

export async function upsertRiskAssessment(input: {
  assessmentKey: string;
  signalKey: string;
  riskModelVersion: string;
  configHash: string;
  valid: boolean;
  initialRisk: Record<string, unknown>;
  positionSizing: Record<string, unknown>;
  portfolioLimits?: Record<string, unknown> | null;
  rejections: string[];
  warnings: string[];
}) {
  const [row] = await db
    .insert(riskAssessments)
    .values({ ...input, actualUserAccountExposureKnown: false })
    .onConflictDoNothing({ target: riskAssessments.assessmentKey })
    .returning();
  return row ?? null;
}

export async function listRiskAssessmentsDb(limit = 50) {
  return db.select().from(riskAssessments).orderBy(desc(riskAssessments.createdAt)).limit(limit);
}

export async function upsertHypotheticalPosition(input: {
  positionKey: string;
  experimentId: string;
  signalKey: string;
  strategyId: string;
  instrument: string;
  timeframe: string;
  direction: string;
  entryTimestamp: Date;
  exitTimestamp?: Date | null;
  entryPrice: string;
  stopLossPrice: string;
  effectiveStopLossPrice: string;
  targets: number[];
  status: string;
  resolved: boolean;
  ambiguous: boolean;
  costModelVersion: string;
  grossReturnPct?: string | null;
  netReturnPct?: string | null;
  realizedR?: string | null;
  netR?: string | null;
  exitLegs: unknown[];
}) {
  const [row] = await db
    .insert(hypotheticalPositions)
    .values(input)
    .onConflictDoNothing({ target: hypotheticalPositions.positionKey })
    .returning();
  return row ?? null;
}

export async function listHypotheticalPositionsDb(strategyId?: string, limit = 100) {
  const q = db.select().from(hypotheticalPositions);
  if (strategyId) {
    return q.where(eq(hypotheticalPositions.strategyId, strategyId)).orderBy(desc(hypotheticalPositions.entryTimestamp)).limit(limit);
  }
  return q.orderBy(desc(hypotheticalPositions.entryTimestamp)).limit(limit);
}

export async function upsertTradeExcursion(input: {
  positionKey: string;
  maePrice: string;
  mfePrice: string;
  maePct: string;
  mfePct: string;
  maeR: string;
  mfeR: string;
  timeToMaeMs: number;
  timeToMfeMs: number;
  holdingHours: string;
  uncapturedFavorableR?: string | null;
  hadLargeMfeBeforeStop: boolean;
  immediateAdverseMove: boolean;
}) {
  const [row] = await db
    .insert(tradeExcursions)
    .values(input)
    .onConflictDoNothing({ target: tradeExcursions.positionKey })
    .returning();
  return row ?? null;
}

export async function listTradeExcursionsDb(limit = 100) {
  return db.select().from(tradeExcursions).orderBy(desc(tradeExcursions.createdAt)).limit(limit);
}

export async function insertPortfolioEquitySnapshots(
  rows: Array<{
    experimentId: string;
    snapshotTimestamp: Date;
    equity: string;
    peakEquity: string;
    drawdownPct: string;
    openPositions: number;
    tradeId: string;
  }>
) {
  if (!rows.length) return [];
  return db.insert(portfolioEquitySnapshots).values(rows).onConflictDoNothing().returning();
}

export async function listPortfolioEquitySnapshotsDb(experimentId?: string, limit = 200) {
  const q = db.select().from(portfolioEquitySnapshots);
  if (experimentId) {
    return q.where(eq(portfolioEquitySnapshots.experimentId, experimentId)).orderBy(desc(portfolioEquitySnapshots.snapshotTimestamp)).limit(limit);
  }
  return q.orderBy(desc(portfolioEquitySnapshots.snapshotTimestamp)).limit(limit);
}

export async function insertDrawdownEvents(
  rows: Array<{
    experimentId: string;
    peakTimestamp: Date;
    troughTimestamp: Date;
    recoveryTimestamp?: Date | null;
    peakEquity: string;
    troughEquity: string;
    drawdownPct: string;
    durationToTroughHours: string;
    recoveryDurationHours?: string | null;
    totalUnderWaterHours: string;
    contributingSymbols: string[];
    tradeCountInDrawdown: number;
  }>
) {
  if (!rows.length) return [];
  return db.insert(drawdownEvents).values(rows).returning();
}

export async function listDrawdownEventsDb(experimentId?: string, limit = 50) {
  const q = db.select().from(drawdownEvents);
  if (experimentId) {
    return q.where(eq(drawdownEvents.experimentId, experimentId)).orderBy(desc(drawdownEvents.drawdownPct)).limit(limit);
  }
  return q.orderBy(desc(drawdownEvents.drawdownPct)).limit(limit);
}

export async function upsertStrategyRiskDiagnostic(input: {
  experimentId: string;
  strategyId: string;
  costModelVersion: string;
  datasetHash: string;
  configHash: string;
  qualificationState: string;
  summary: Record<string, unknown>;
  failureAttribution: Record<string, unknown>;
}) {
  const [row] = await db
    .insert(strategyRiskDiagnostics)
    .values(input)
    .onConflictDoUpdate({
      target: strategyRiskDiagnostics.experimentId,
      set: {
        qualificationState: input.qualificationState,
        summary: input.summary,
        failureAttribution: input.failureAttribution
      }
    })
    .returning();
  return row;
}

export async function listStrategyRiskDiagnosticsDb(strategyId?: string, limit = 50) {
  const q = db.select().from(strategyRiskDiagnostics);
  if (strategyId) {
    return q.where(eq(strategyRiskDiagnostics.strategyId, strategyId)).orderBy(desc(strategyRiskDiagnostics.createdAt)).limit(limit);
  }
  return q.orderBy(desc(strategyRiskDiagnostics.createdAt)).limit(limit);
}
