import { deterministicHexHash } from "./news-intelligence.js";

export type TradeLifecycleStatus =
  | "OPEN"
  | "CLOSED"
  | "CANCELLED"
  | "INVALID"
  | "INCOMPLETE_EVIDENCE";

export type TradeCorrectionRecord = {
  correctionId: string;
  correctedAt: string;
  reason: string;
  field: string;
  previousValue: unknown;
  newValue: unknown;
};

export interface ResearchTradeEvidence {
  tradeId: string;
  strategyId: string;
  strategyVersion: string;
  experimentId: string | null;
  configHash: string;

  symbol: string;
  timeframe: string;
  direction: "LONG" | "SHORT";

  entryTimestamp: string;
  exitTimestamp: string | null;

  entryPrice: number;
  exitPrice: number | null;
  initialStopPrice: number;
  targetPrice: number | null;

  grossReturnR: number | null;
  netReturnR: number | null;

  feesR: number | null;
  slippageR: number | null;
  fundingR: number | null;

  mfeR: number | null;
  maeR: number | null;
  mfePrice?: number | null;
  maePrice?: number | null;

  entryRegime: string | null;
  exitRegime: string | null;
  exitRegimeTimestamp?: string | null;
  exitRegimeEngineVersion?: string | null;
  exitRegimeStatus?: string | null;
  exitRegimeReason?: string | null;

  entrySignalId: string | null;
  evidenceSnapshotId: string | null;

  clusterId: string | null;
  clusterIds?: Record<string, string> | null;
  reconstructionStatus?: string | null;
  sourceCandleCount?: number | null;
  split?: "TRAIN" | "VAL" | "OOS" | "FORWARD" | null;

  lifecycleStatus: TradeLifecycleStatus;
  outcome: string;
  evidenceSource: string;
  missingDataReasons: string[];
  immutableHash: string;
  corrections: TradeCorrectionRecord[];
  createdAt: string;
}

export type TradeValidationResult = {
  accepted: ResearchTradeEvidence[];
  rejectedDuplicates: Array<{ tradeId: string; reason: string }>;
  invalidCount: number;
  incompleteCount: number;
  openCount: number;
  closedCount: number;
};

function isFinitePositive(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v) && v > 0;
}

function parseIsoMs(iso: string | null | undefined): number | null {
  if (!iso) return null;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : null;
}

/**
 * Normalizes and validates a raw research trade record without inventing missing fields.
 * Incomplete or invalid trades are explicitly tagged and excluded from closed-trade metrics.
 */
export function normalizeResearchTradeEvidence(
  raw: Omit<ResearchTradeEvidence, "lifecycleStatus" | "missingDataReasons" | "immutableHash" | "corrections"> & {
    lifecycleStatus?: TradeLifecycleStatus;
    missingDataReasons?: string[];
    corrections?: TradeCorrectionRecord[];
  }
): ResearchTradeEvidence {
  const missing: string[] = [...(raw.missingDataReasons ?? [])];
  const entryMs = parseIsoMs(raw.entryTimestamp);
  const exitMs = parseIsoMs(raw.exitTimestamp);

  let status: TradeLifecycleStatus = raw.lifecycleStatus ?? "CLOSED";

  if (!raw.tradeId || !raw.strategyId || !raw.configHash || !raw.symbol) {
    status = "INVALID";
    missing.push("MISSING_CORE_IDENTITY");
  }
  if (entryMs === null) {
    status = "INVALID";
    missing.push("INVALID_ENTRY_TIMESTAMP");
  }
  if (!isFinitePositive(raw.entryPrice) || !isFinitePositive(raw.initialStopPrice)) {
    status = "INVALID";
    missing.push("INVALID_ENTRY_OR_STOP_PRICE");
  }
  if (raw.exitTimestamp !== null && exitMs === null) {
    status = "INVALID";
    missing.push("INVALID_EXIT_TIMESTAMP");
  }
  if (entryMs !== null && exitMs !== null && exitMs < entryMs) {
    status = "INVALID";
    missing.push("ENTRY_AFTER_EXIT");
  }

  if (status !== "INVALID" && status !== "CANCELLED") {
    if (raw.exitTimestamp === null) {
      status = "OPEN";
    } else if (
      raw.netReturnR === null ||
      !Number.isFinite(raw.netReturnR) ||
      raw.grossReturnR === null ||
      !Number.isFinite(raw.grossReturnR)
    ) {
      status = "INCOMPLETE_EVIDENCE";
      missing.push("MISSING_REALIZED_RETURN_R");
    } else {
      status = "CLOSED";
    }
  }

  if (raw.mfeR === null) missing.push("MFE_UNAVAILABLE");
  if (raw.maeR === null) missing.push("MAE_UNAVAILABLE");
  if (raw.exitRegime === null) missing.push("EXIT_REGIME_UNAVAILABLE");

  const dedupMissing = Array.from(new Set(missing));
  const corePayload = {
    tradeId: raw.tradeId,
    strategyId: raw.strategyId,
    configHash: raw.configHash,
    symbol: raw.symbol,
    timeframe: raw.timeframe,
    direction: raw.direction,
    entryTimestamp: raw.entryTimestamp,
    exitTimestamp: raw.exitTimestamp,
    entryPrice: raw.entryPrice,
    exitPrice: raw.exitPrice,
    initialStopPrice: raw.initialStopPrice,
    grossReturnR: raw.grossReturnR,
    netReturnR: raw.netReturnR,
    lifecycleStatus: status
  };

  return {
    ...raw,
    lifecycleStatus: status,
    missingDataReasons: dedupMissing,
    immutableHash: deterministicHexHash(JSON.stringify(corePayload)).slice(0, 16),
    corrections: [...(raw.corrections ?? [])]
  };
}

export function validateTradeEvidenceBatch(
  records: ReadonlyArray<
    Omit<ResearchTradeEvidence, "lifecycleStatus" | "missingDataReasons" | "immutableHash" | "corrections"> & {
      lifecycleStatus?: TradeLifecycleStatus;
      missingDataReasons?: string[];
      corrections?: TradeCorrectionRecord[];
    }
  >
): TradeValidationResult {
  const seen = new Set<string>();
  const accepted: ResearchTradeEvidence[] = [];
  const rejectedDuplicates: Array<{ tradeId: string; reason: string }> = [];
  let invalidCount = 0;
  let incompleteCount = 0;
  let openCount = 0;
  let closedCount = 0;

  for (const r of records) {
    if (seen.has(r.tradeId)) {
      rejectedDuplicates.push({ tradeId: r.tradeId, reason: "DUPLICATE_TRADE_ID" });
      continue;
    }
    seen.add(r.tradeId);
    const norm = normalizeResearchTradeEvidence(r);
    accepted.push(norm);
    if (norm.lifecycleStatus === "INVALID") invalidCount += 1;
    else if (norm.lifecycleStatus === "INCOMPLETE_EVIDENCE") incompleteCount += 1;
    else if (norm.lifecycleStatus === "OPEN") openCount += 1;
    else if (norm.lifecycleStatus === "CLOSED") closedCount += 1;
  }

  return {
    accepted,
    rejectedDuplicates,
    invalidCount,
    incompleteCount,
    openCount,
    closedCount
  };
}

/**
 * Appends an audited correction to an immutable trade evidence record
 * without erasing its original immutableHash or prior values.
 */
export function appendTradeEvidenceCorrection(
  record: ResearchTradeEvidence,
  input: {
    correctedAt: string;
    reason: string;
    field: keyof Pick<ResearchTradeEvidence, "exitPrice" | "netReturnR" | "grossReturnR" | "clusterId" | "outcome">;
    newValue: ResearchTradeEvidence[keyof Pick<ResearchTradeEvidence, "exitPrice" | "netReturnR" | "grossReturnR" | "clusterId" | "outcome">];
  }
): ResearchTradeEvidence {
  const previousValue = record[input.field];
  const correctionId = deterministicHexHash(
    JSON.stringify({ tradeId: record.tradeId, at: input.correctedAt, field: input.field, newValue: input.newValue })
  ).slice(0, 12);
  const updated: ResearchTradeEvidence = {
    ...record,
    [input.field]: input.newValue,
    corrections: [
      ...record.corrections,
      {
        correctionId,
        correctedAt: input.correctedAt,
        reason: input.reason,
        field: input.field,
        previousValue,
        newValue: input.newValue
      }
    ]
  };
  return updated;
}
