import { donchianAtrSeries, type DonchianBarInput } from "./donchian-swing.js";
import { deterministicHexHash } from "./news-intelligence.js";

export type MarketTimeframe = "15m" | "1h" | "4h" | "1d";

export const TIMEFRAME_PERIOD_MS: Record<MarketTimeframe, number> = {
  "15m": 900_000,
  "1h": 3_600_000,
  "4h": 14_400_000,
  "1d": 86_400_000
};

export type DataIntegrityReport = {
  snapshotHash: string;
  symbol: string;
  timeframe: MarketTimeframe;
  totalInputBars: number;
  validClosedBars: number;
  incompleteBars: number;
  invalidOhlcBars: number;
  duplicateTimestamps: number;
  outOfOrderCount: number;
  unalignedTimestamps: number;
  missingBarsCount: number;
  volumeAnomalyCount: number;
  priceJumpAnomalyCount: number;
  latestCloseTime: number | null;
  stalenessMs: number | null;
  qualityScore: number; // 0..100
  components: {
    completenessScore: number; // 0..25
    integrityScore: number;    // 0..25
    continuityScore: number;   // 0..20
    freshnessScore: number;    // 0..20
    anomalyScore: number;      // 0..10
  };
  blockSignalGeneration: boolean;
  blockingReasons: string[];
};

export function assessMarketDataIntegrity(input: {
  symbol: string;
  timeframe: MarketTimeframe;
  candles: readonly DonchianBarInput[];
  nowMs: number;
  maxStaleMs?: number;
  minRequiredBars?: number;
  jumpAtrThreshold?: number;
  volumeZThreshold?: number;
}): DataIntegrityReport {
  const periodMs = TIMEFRAME_PERIOD_MS[input.timeframe];
  const maxStaleMs = input.maxStaleMs ?? periodMs * 2.5;
  const minRequiredBars = input.minRequiredBars ?? 100;
  const jumpAtrThreshold = input.jumpAtrThreshold ?? 6.0;
  const volumeZThreshold = input.volumeZThreshold ?? 4.5;

  let incompleteBars = 0;
  let invalidOhlcBars = 0;
  let outOfOrderCount = 0;
  let unalignedTimestamps = 0;
  let prevOpenTime = -Infinity;

  const validRaw: Array<{ openTime: number; open: number; high: number; low: number; close: number; volume: number }> = [];

  for (const c of input.candles) {
    const closeMs = c.closeTime ?? c.openTime + periodMs - 1;
    if (c.complete === false || closeMs > input.nowMs) {
      incompleteBars += 1;
      continue;
    }
    if (c.openTime < prevOpenTime) {
      outOfOrderCount += 1;
    }
    prevOpenTime = c.openTime;

    if (c.openTime % periodMs !== 0) {
      unalignedTimestamps += 1;
    }

    const vol = c.volume ?? 0;
    const vals = [c.open, c.high, c.low, c.close];
    if (
      !Number.isFinite(c.openTime) ||
      !vals.every(Number.isFinite) ||
      vals.some((v) => v <= 0) ||
      !Number.isFinite(vol) ||
      vol < 0 ||
      c.high < Math.max(c.open, c.close, c.low) ||
      c.low > Math.min(c.open, c.close, c.high)
    ) {
      invalidOhlcBars += 1;
      continue;
    }
    validRaw.push({ openTime: c.openTime, open: c.open, high: c.high, low: c.low, close: c.close, volume: vol });
  }

  validRaw.sort((a, b) => a.openTime - b.openTime);
  let duplicateTimestamps = 0;
  const bars: typeof validRaw = [];
  for (const b of validRaw) {
    if (bars.length > 0 && bars[bars.length - 1]!.openTime === b.openTime) {
      duplicateTimestamps += 1;
      continue;
    }
    bars.push(b);
  }

  let missingBarsCount = 0;
  for (let i = 1; i < bars.length; i++) {
    const diff = bars[i]!.openTime - bars[i - 1]!.openTime;
    if (diff > periodMs) {
      missingBarsCount += Math.floor(diff / periodMs) - 1;
    }
  }

  let priceJumpAnomalyCount = 0;
  let volumeAnomalyCount = 0;
  if (bars.length >= 20) {
    const atr = donchianAtrSeries(bars, 14);
    for (let i = 15; i < bars.length; i++) {
      const a = atr[i - 1]!;
      if (a > 0 && Math.abs(bars[i]!.close - bars[i - 1]!.close) / a > jumpAtrThreshold) {
        priceJumpAnomalyCount += 1;
      }
    }
    const vols = bars.map((b) => b.volume);
    const meanVol = vols.reduce((a, b) => a + b, 0) / vols.length;
    const sdVol = Math.sqrt(vols.reduce((acc, v) => acc + (v - meanVol) ** 2, 0) / Math.max(1, vols.length - 1));
    if (sdVol > 0) {
      for (const v of vols) {
        if ((v - meanVol) / sdVol > volumeZThreshold) volumeAnomalyCount += 1;
      }
    }
  }

  const latestCloseTime = bars.length > 0 ? bars[bars.length - 1]!.openTime + periodMs - 1 : null;
  const stalenessMs = latestCloseTime !== null ? Math.max(0, input.nowMs - latestCloseTime) : null;

  const completenessScore = bars.length >= minRequiredBars ? 25 : Math.round((bars.length / minRequiredBars) * 25);
  const integrityScore = Math.max(0, 25 - invalidOhlcBars * 5 - duplicateTimestamps * 2 - unalignedTimestamps * 3);
  const continuityScore = Math.max(0, 20 - missingBarsCount * 2 - outOfOrderCount * 2);
  const freshnessScore =
    stalenessMs === null ? 0 : stalenessMs <= maxStaleMs ? 20 : Math.max(0, 20 - Math.ceil((stalenessMs - maxStaleMs) / periodMs) * 5);
  const anomalyScore = Math.max(0, 10 - priceJumpAnomalyCount * 2 - volumeAnomalyCount);

  const qualityScore = completenessScore + integrityScore + continuityScore + freshnessScore + anomalyScore;
  const blockingReasons: string[] = [];
  if (bars.length < minRequiredBars) blockingReasons.push("INSUFFICIENT_CLOSED_CANDLES");
  if (stalenessMs === null || stalenessMs > maxStaleMs) blockingReasons.push("STALE_MARKET_DATA");
  if (invalidOhlcBars > 0) blockingReasons.push("INVALID_OHLC_DETECTED");

  const snapshotHash = deterministicHexHash(
    `${input.symbol}|${input.timeframe}|${bars.length}|${latestCloseTime ?? 0}|${qualityScore}`
  ).slice(0, 16);

  return {
    snapshotHash,
    symbol: input.symbol,
    timeframe: input.timeframe,
    totalInputBars: input.candles.length,
    validClosedBars: bars.length,
    incompleteBars,
    invalidOhlcBars,
    duplicateTimestamps,
    outOfOrderCount,
    unalignedTimestamps,
    missingBarsCount,
    volumeAnomalyCount,
    priceJumpAnomalyCount,
    latestCloseTime,
    stalenessMs,
    qualityScore,
    components: {
      completenessScore,
      integrityScore,
      continuityScore,
      freshnessScore,
      anomalyScore
    },
    blockSignalGeneration: blockingReasons.length > 0,
    blockingReasons
  };
}

export function assessCrossTimeframeConsistency(input: {
  ltfBars: readonly DonchianBarInput[];
  ltfTimeframe: MarketTimeframe;
  htfBars: readonly DonchianBarInput[];
  htfTimeframe: MarketTimeframe;
  tolerancePct?: number;
}): {
  checkedHtfBars: number;
  inconsistentBars: number;
  consistent: boolean;
} {
  const htfMs = TIMEFRAME_PERIOD_MS[input.htfTimeframe];
  const ltfMs = TIMEFRAME_PERIOD_MS[input.ltfTimeframe];
  const expectedCount = Math.round(htfMs / ltfMs);
  const tol = input.tolerancePct ?? 0.002;
  if (expectedCount <= 1) return { checkedHtfBars: 0, inconsistentBars: 0, consistent: true };

  let checkedHtfBars = 0;
  let inconsistentBars = 0;
  for (const h of input.htfBars) {
    const children = input.ltfBars.filter((l) => l.openTime >= h.openTime && l.openTime < h.openTime + htfMs);
    if (children.length !== expectedCount) continue;
    checkedHtfBars += 1;
    const childHigh = Math.max(...children.map((c) => c.high));
    const childLow = Math.min(...children.map((c) => c.low));
    const highDiff = Math.abs(childHigh - h.high) / Math.max(h.high, 1e-9);
    const lowDiff = Math.abs(childLow - h.low) / Math.max(h.low, 1e-9);
    if (highDiff > tol || lowDiff > tol) {
      inconsistentBars += 1;
    }
  }
  return { checkedHtfBars, inconsistentBars, consistent: inconsistentBars === 0 };
}
