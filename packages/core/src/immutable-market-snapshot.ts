import { createHash } from "node:crypto";
import { TIMEFRAME_PERIOD_MS, type MarketTimeframe } from "./data-integrity.js";

export type CanonicalSnapshotCandle = {
  symbol: string;
  timeframe: MarketTimeframe;
  openTimestamp: number;
  closeTimestamp: number;
  openDecimal: string;
  highDecimal: string;
  lowDecimal: string;
  closeDecimal: string;
  volumeDecimal: string;
  isComplete: boolean;
};

export type FixedEvaluationBoundaries = {
  boundaryVersion: "fixed-utc-v1";
  trainStartMs: number;
  trainEndMs: number;
  valStartMs: number;
  valEndMs: number;
  oosStartMs: number;
  oosEndMs: number;
};

export type ImmutableMarketSnapshotManifest = {
  snapshotId: string;
  snapshotVersion: "snap-v1";
  canonicalizationVersion: "canon-dec-v1";
  sourceQueryVersion: string;
  createdAt: string;
  sourceDataset: string;
  snapshotStatus: "FROZEN_IMMUTABLE" | "LEGACY_UNFROZEN";
  symbolUniverse: string[];
  timeframes: MarketTimeframe[];
  firstCandleTimestamp: number | null;
  lastCandleTimestamp: number | null;
  countsBySymbolTimeframe: Record<string, number>;
  totalUniqueCompleteCandles: number;
  duplicateCount: number;
  incompleteCount: number;
  missingCandleCount: number;
  contentChecksum: string;
  snapshotChecksum: string;
  evaluationBoundaries: FixedEvaluationBoundaries | null;
};

export type ImmutableMarketSnapshot = {
  manifest: ImmutableMarketSnapshotManifest;
  frozenCandles: readonly CanonicalSnapshotCandle[];
};

function canonicalLine(c: CanonicalSnapshotCandle): string {
  return [
    c.symbol,
    c.timeframe,
    c.openTimestamp,
    c.closeTimestamp,
    c.openDecimal,
    c.highDecimal,
    c.lowDecimal,
    c.closeDecimal,
    c.volumeDecimal,
    c.isComplete ? "1" : "0"
  ].join("|");
}

/**
 * Builds an immutable, content-addressed historical market-data snapshot.
 * Preserves exact decimal strings, sorts canonically by (symbol, timeframe, openTimestamp),
 * and isolates frozen evidence from future live candle ingestion or source mutations.
 */
export function createImmutableMarketSnapshot(input: {
  sourceDataset: string;
  sourceQueryVersion?: string;
  createdAt: string;
  candles: readonly CanonicalSnapshotCandle[];
  evaluationBoundaries?: FixedEvaluationBoundaries | null;
}): ImmutableMarketSnapshot {
  const dedup = new Map<string, CanonicalSnapshotCandle>();
  let duplicateCount = 0;
  let incompleteCount = 0;

  for (const raw of input.candles) {
    if (!raw.isComplete) {
      incompleteCount += 1;
      continue;
    }
    const key = `${raw.symbol}|${raw.timeframe}|${raw.openTimestamp}`;
    if (dedup.has(key)) {
      duplicateCount += 1;
      continue;
    }
    dedup.set(key, { ...raw });
  }

  const sorted = Array.from(dedup.values()).sort(
    (a, b) =>
      a.symbol.localeCompare(b.symbol) ||
      a.timeframe.localeCompare(b.timeframe) ||
      a.openTimestamp - b.openTimestamp
  );

  const frozenCandles: readonly CanonicalSnapshotCandle[] = Object.freeze(
    sorted.map((c) => Object.freeze({ ...c }))
  );

  const countsBySymbolTimeframe: Record<string, number> = {};
  const bySeries = new Map<string, number[]>();
  const syms = new Set<string>();
  const tfs = new Set<MarketTimeframe>();

  for (const c of frozenCandles) {
    syms.add(c.symbol);
    tfs.add(c.timeframe);
    const k = `${c.symbol}:${c.timeframe}`;
    countsBySymbolTimeframe[k] = (countsBySymbolTimeframe[k] ?? 0) + 1;
    const arr = bySeries.get(k) ?? [];
    arr.push(c.openTimestamp);
    bySeries.set(k, arr);
  }

  let missingCandleCount = 0;
  for (const [k, times] of bySeries.entries()) {
    const tf = k.split(":")[1] as MarketTimeframe;
    const periodMs = TIMEFRAME_PERIOD_MS[tf];
    for (let i = 1; i < times.length; i++) {
      const diff = times[i]! - times[i - 1]!;
      if (diff > periodMs) {
        missingCandleCount += Math.floor(diff / periodMs) - 1;
      }
    }
  }

  const contentHash = createHash("sha256");
  for (const c of frozenCandles) {
    contentHash.update(canonicalLine(c));
    contentHash.update("\n");
  }
  const contentChecksum = contentHash.digest("hex");

  const symbolUniverse = Array.from(syms).sort();
  const timeframes = Array.from(tfs).sort() as MarketTimeframe[];
  const firstCandleTimestamp =
    frozenCandles.length > 0 ? Math.min(...frozenCandles.map((c) => c.openTimestamp)) : null;
  const lastCandleTimestamp =
    frozenCandles.length > 0 ? Math.max(...frozenCandles.map((c) => c.openTimestamp)) : null;

  const boundaries = input.evaluationBoundaries ?? null;
  const metaPayload = JSON.stringify({
    snapshotVersion: "snap-v1",
    canonicalizationVersion: "canon-dec-v1",
    sourceDataset: input.sourceDataset,
    symbolUniverse,
    timeframes,
    firstCandleTimestamp,
    lastCandleTimestamp,
    countsBySymbolTimeframe,
    contentChecksum,
    evaluationBoundaries: boundaries
  });
  const snapshotChecksum = createHash("sha256").update(metaPayload).digest("hex");
  const snapshotId = `snap-${snapshotChecksum.slice(0, 16)}`;

  const manifest: ImmutableMarketSnapshotManifest = Object.freeze({
    snapshotId,
    snapshotVersion: "snap-v1",
    canonicalizationVersion: "canon-dec-v1",
    sourceQueryVersion: input.sourceQueryVersion ?? "query-v1",
    createdAt: input.createdAt,
    sourceDataset: input.sourceDataset,
    snapshotStatus: "FROZEN_IMMUTABLE",
    symbolUniverse,
    timeframes,
    firstCandleTimestamp,
    lastCandleTimestamp,
    countsBySymbolTimeframe,
    totalUniqueCompleteCandles: frozenCandles.length,
    duplicateCount,
    incompleteCount,
    missingCandleCount,
    contentChecksum,
    snapshotChecksum,
    evaluationBoundaries: boundaries
  });

  return { manifest, frozenCandles };
}

/**
 * Resolves TRAIN / VAL / OOS split using fixed UTC boundaries (never dynamic row counts).
 */
export function resolveFixedEvaluationSplit(
  timestampMs: number,
  boundaries: FixedEvaluationBoundaries
): "TRAIN" | "VAL" | "OOS" | "OUT_OF_RANGE" {
  if (timestampMs >= boundaries.trainStartMs && timestampMs <= boundaries.trainEndMs) return "TRAIN";
  if (timestampMs >= boundaries.valStartMs && timestampMs <= boundaries.valEndMs) return "VAL";
  if (timestampMs >= boundaries.oosStartMs && timestampMs <= boundaries.oosEndMs) return "OOS";
  return "OUT_OF_RANGE";
}

/**
 * Marks legacy exports that lack a frozen market-data snapshot explicitly.
 */
export function markLegacyUnfrozenSnapshot(input: {
  legacyReportId: string;
  evaluatedAt: string | null;
}): {
  snapshotStatus: "LEGACY_UNFROZEN";
  legacyReportId: string;
  evaluatedAt: string | null;
  reproducibilityLimitation: string;
} {
  return {
    snapshotStatus: "LEGACY_UNFROZEN",
    legacyReportId: input.legacyReportId,
    evaluatedAt: input.evaluatedAt,
    reproducibilityLimitation:
      "Generated prior to immutable snapshot manifests; dynamic row-count splits cannot guarantee bit-for-bit re-extraction after live candle ingestion."
  };
}
