import type { CandleInterval, NormalizedCandle } from "./index.js";

export const INTERVAL_MS: Record<CandleInterval, number> = {
  "1m": 60_000,
  "5m": 300_000,
  "15m": 900_000,
  "1h": 3_600_000,
  "4h": 14_400_000,
  "1d": 86_400_000
};

export function validateNormalizedCandle(candle: NormalizedCandle): void {
  if (!candle.symbol || !candle.provider) throw new Error("Candle is missing provider or symbol");
  if (!(candle.interval in INTERVAL_MS)) throw new Error("Unsupported candle interval");
  const values = [candle.open, candle.high, candle.low, candle.close].map(Number);
  if (values.some((value) => !Number.isFinite(value) || value <= 0)) throw new Error("Candle prices must be finite and positive");
  const [open, high, low, close] = values as [number, number, number, number];
  if (high < Math.max(open, close, low) || low > Math.min(open, close, high)) throw new Error("Candle OHLC bounds are invalid");
  if (!(candle.openTime instanceof Date) || Number.isNaN(candle.openTime.getTime())) throw new Error("Invalid candle open time");
  if (!(candle.closeTime instanceof Date) || Number.isNaN(candle.closeTime.getTime())) throw new Error("Invalid candle close time");
  if (candle.closeTime.getTime() <= candle.openTime.getTime()) throw new Error("Candle close time must follow open time");
  if (candle.volume !== null && (!Number.isFinite(Number(candle.volume)) || Number(candle.volume) < 0)) throw new Error("Candle volume is invalid");
}

export function normalizeCandles(candles: NormalizedCandle[]): NormalizedCandle[] {
  const byOpen = new Map<number, NormalizedCandle>();
  for (const candle of candles) {
    validateNormalizedCandle(candle);
    byOpen.set(candle.openTime.getTime(), candle);
  }
  return [...byOpen.values()].sort((a, b) => a.openTime.getTime() - b.openTime.getTime());
}

export function isForexMarketClosed(time: Date): boolean {
  const day = time.getUTCDay();
  const hour = time.getUTCHours();
  if (day === 6) return true;
  if (day === 5 && hour >= 21) return true;
  if (day === 0 && hour < 22) return true;
  return false;
}

export type CandleGap = { from: Date; to: Date; missing: number };

export function findMissingCandles(
  candles: NormalizedCandle[],
  interval: CandleInterval,
  market: "crypto_perpetual" | "forex" = "crypto_perpetual",
  maxGaps = 500
): CandleGap[] {
  const ordered = [...candles].sort((a, b) => a.openTime.getTime() - b.openTime.getTime());
  const step = INTERVAL_MS[interval];
  const gaps: CandleGap[] = [];
  for (let i = 1; i < ordered.length && gaps.length < maxGaps; i++) {
    const previous = ordered[i - 1]!.openTime.getTime();
    const current = ordered[i]!.openTime.getTime();
    if (current - previous <= step) continue;
    let missing = 0;
    for (let time = previous + step; time < current; time += step) {
      if (market === "forex" && isForexMarketClosed(new Date(time))) continue;
      missing += 1;
    }
    if (missing > 0) gaps.push({ from: new Date(previous + step), to: new Date(current - step), missing });
  }
  return gaps;
}

export function isCandleStale(
  latestCloseTime: Date,
  interval: CandleInterval,
  market: "crypto_perpetual" | "forex",
  now = new Date(),
  toleranceIntervals = 2
): boolean {
  if (market === "forex" && isForexMarketClosed(now)) return false;
  const age = now.getTime() - latestCloseTime.getTime();
  return age > INTERVAL_MS[interval] * toleranceIntervals;
}

export type DataQualityState = "HEALTHY" | "DELAYED" | "INCOMPLETE" | "STALE" | "INVALID" | "UNAVAILABLE";

export type CandleIntegrityResult = {
  valid: boolean;
  reasons: string[];
};

export function validateCandleIntegrity(
  candle: NormalizedCandle,
  options: { nowMs?: number; futureToleranceMs?: number; enforceBoundaryAlignment?: boolean } = {}
): CandleIntegrityResult {
  const reasons: string[] = [];
  try {
    validateNormalizedCandle(candle);
  } catch (error) {
    reasons.push(error instanceof Error ? error.message : "Invalid candle");
  }
  const step = INTERVAL_MS[candle.interval];
  const nowMs = options.nowMs ?? Date.now();
  const futureTol = options.futureToleranceMs ?? step ?? 60_000;
  if (candle.openTime.getTime() > nowMs + futureTol) {
    reasons.push("Candle open time is in the future");
  }
  const enforceBoundary =
    options.enforceBoundaryAlignment ?? (candle.market === "crypto_perpetual" && candle.interval !== "1d");
  if (enforceBoundary && step && candle.openTime.getTime() % step !== 0) {
    reasons.push("Candle open time is not aligned to timeframe boundary");
  }
  return { valid: reasons.length === 0, reasons };
}

export type MarketDataQualityAssessment = {
  symbol: string;
  provider: string;
  market: "crypto_perpetual" | "forex";
  timeframe: CandleInterval;
  instrumentAvailable: boolean;
  providerStatus: "healthy" | "degraded" | "unavailable";
  qualityState: DataQualityState;
  latestCandleTime: string | null;
  expectedLatestCloseTime: string;
  dataAgeMs: number | null;
  candleCount: number;
  missingCandleCount: number;
  duplicateCount: number;
  invalidCount: number;
  incompleteCount: number;
  completenessPct: number;
  longestGapCandles: number;
  reasons: string[];
};

export function assessMarketDataQuality(input: {
  symbol: string;
  provider: string;
  market: "crypto_perpetual" | "forex";
  timeframe: CandleInterval;
  candles: NormalizedCandle[];
  instrumentAvailable?: boolean;
  providerStatus?: "healthy" | "degraded" | "unavailable";
  now?: Date;
  minCompletenessPct?: number;
  delayToleranceIntervals?: number;
  staleToleranceIntervals?: number;
}): MarketDataQualityAssessment {
  const now = input.now ?? new Date();
  const nowMs = now.getTime();
  const step = INTERVAL_MS[input.timeframe];
  const instrumentAvailable = input.instrumentAvailable ?? true;
  const providerStatus = input.providerStatus ?? "healthy";
  const minCompletenessPct = input.minCompletenessPct ?? 95;
  const delayTol = input.delayToleranceIntervals ?? 1.5;
  const staleTol = input.staleToleranceIntervals ?? 3;
  const expectedLatestCloseMs = Math.floor(nowMs / step) * step - 1;
  const expectedLatestCloseTime = new Date(expectedLatestCloseMs).toISOString();

  if (!instrumentAvailable || providerStatus === "unavailable" || input.candles.length === 0) {
    const reasons: string[] = [];
    if (!instrumentAvailable) reasons.push("Instrument disabled or unavailable");
    if (providerStatus === "unavailable") reasons.push("Market data provider unavailable");
    if (input.candles.length === 0) reasons.push("No candles available");
    return {
      symbol: input.symbol,
      provider: input.provider,
      market: input.market,
      timeframe: input.timeframe,
      instrumentAvailable,
      providerStatus,
      qualityState: "UNAVAILABLE",
      latestCandleTime: null,
      expectedLatestCloseTime,
      dataAgeMs: null,
      candleCount: 0,
      missingCandleCount: 0,
      duplicateCount: 0,
      invalidCount: 0,
      incompleteCount: 0,
      completenessPct: 0,
      longestGapCandles: 0,
      reasons
    };
  }

  const seenOpen = new Set<number>();
  let duplicateCount = 0;
  let invalidCount = 0;
  let incompleteCount = 0;
  const validClosed: NormalizedCandle[] = [];
  const reasons: string[] = [];

  for (const c of input.candles) {
    const t = c.openTime.getTime();
    if (seenOpen.has(t)) duplicateCount += 1;
    seenOpen.add(t);
    const check = validateCandleIntegrity(c, { nowMs });
    if (!check.valid) {
      invalidCount += 1;
      for (const r of check.reasons) {
        if (!reasons.includes(r)) reasons.push(r);
      }
      continue;
    }
    if (!c.complete) incompleteCount += 1;
    else validClosed.push(c);
  }

  const deduped = [...new Map(validClosed.map((c) => [c.openTime.getTime(), c])).values()].sort(
    (a, b) => a.openTime.getTime() - b.openTime.getTime()
  );

  const gaps = findMissingCandles(deduped, input.timeframe, input.market);
  const missingCandleCount = gaps.reduce((s, g) => s + g.missing, 0);
  const longestGapCandles = gaps.reduce((m, g) => Math.max(m, g.missing), 0);
  const expectedCount = deduped.length + missingCandleCount;
  const completenessPct = expectedCount > 0 ? Number(((deduped.length / expectedCount) * 100).toFixed(2)) : 0;

  const latest = deduped.at(-1);
  const latestCloseMs = latest ? latest.closeTime.getTime() : null;
  const dataAgeMs = latestCloseMs !== null ? Math.max(0, nowMs - latestCloseMs) : null;
  const marketClosed = input.market === "forex" && isForexMarketClosed(now);

  let qualityState: DataQualityState = "HEALTHY";
  if (invalidCount > 0 || deduped.length === 0) {
    qualityState = "INVALID";
    if (deduped.length === 0) reasons.push("No valid closed candles");
  } else if (!marketClosed && dataAgeMs !== null && dataAgeMs > step * staleTol) {
    qualityState = "STALE";
    reasons.push(`Data age ${Math.round(dataAgeMs / 60_000)}m exceeds stale threshold`);
  } else if (completenessPct < minCompletenessPct) {
    qualityState = "INCOMPLETE";
    reasons.push(`Completeness ${completenessPct}% below ${minCompletenessPct}% threshold (${missingCandleCount} missing)`);
  } else if (!marketClosed && dataAgeMs !== null && dataAgeMs > step * delayTol) {
    qualityState = "DELAYED";
    reasons.push(`Data age ${Math.round(dataAgeMs / 60_000)}m exceeds delay threshold`);
  } else if (providerStatus === "degraded") {
    qualityState = "DELAYED";
    reasons.push("Provider status degraded");
  }

  return {
    symbol: input.symbol,
    provider: input.provider,
    market: input.market,
    timeframe: input.timeframe,
    instrumentAvailable,
    providerStatus,
    qualityState,
    latestCandleTime: latest ? latest.closeTime.toISOString() : null,
    expectedLatestCloseTime,
    dataAgeMs,
    candleCount: deduped.length,
    missingCandleCount,
    duplicateCount,
    invalidCount,
    incompleteCount,
    completenessPct,
    longestGapCandles,
    reasons
  };
}

export type TimeframeCoverageHealth = {
  symbol: string;
  provider: string;
  market: "crypto_perpetual" | "forex";
  timeframe: CandleInterval;
  enabled: boolean;
  available: boolean;
  pricePrecision: number;
  verifiedAt: string | null;
  providerStatus: "healthy" | "degraded" | "unavailable";
  qualityState: DataQualityState;
  latestCandleTime: string | null;
  oldestCandleTime: string | null;
  dataAgeMs: number | null;
  dataAgeSeconds: number | null;
  candleCount: number;
  incompleteCount: number;
  expectedCandlesEstimate: number;
  missingCandlesEstimate: number;
  eligibleForSignalGeneration: boolean;
  reasons: string[];
};

export function assessTimeframeCoverageHealth(input: {
  symbol: string;
  provider: string;
  market: "crypto_perpetual" | "forex";
  timeframe: CandleInterval;
  enabled: boolean;
  available: boolean;
  pricePrecision?: number;
  verifiedAt?: Date | null;
  latest?: Date | null;
  oldest?: Date | null;
  candleCount: number;
  incompleteCount?: number;
  providerStatus?: "healthy" | "degraded" | "unavailable";
  now?: Date;
  minHistoryCandles?: number;
  staleToleranceIntervals?: number;
}): TimeframeCoverageHealth {
  const now = input.now ?? new Date();
  const nowMs = now.getTime();
  const step = INTERVAL_MS[input.timeframe];
  const providerStatus = input.providerStatus ?? "healthy";
  const minHistory = input.minHistoryCandles ?? 60;
  const staleTol = input.staleToleranceIntervals ?? 3;
  const isTonDisabled = input.symbol.toUpperCase() === "TONUSDT";
  const enabled = isTonDisabled ? false : input.enabled;
  const available = isTonDisabled ? false : input.available;
  const latestMs = input.latest ? new Date(input.latest).getTime() : null;
  const oldestMs = input.oldest ? new Date(input.oldest).getTime() : null;
  const dataAgeMs = latestMs !== null && Number.isFinite(latestMs) ? Math.max(0, nowMs - latestMs) : null;
  const marketClosed = input.market === "forex" && isForexMarketClosed(now);

  let expectedCandlesEstimate = input.candleCount;
  let missingCandlesEstimate = 0;
  if (oldestMs !== null && latestMs !== null && latestMs >= oldestMs) {
    if (input.market === "crypto_perpetual") {
      expectedCandlesEstimate = Math.max(input.candleCount, Math.floor((latestMs - oldestMs) / step) + 1);
      missingCandlesEstimate = Math.max(0, expectedCandlesEstimate - input.candleCount);
    } else if (input.market === "forex") {
      // Approximate 5/7 trading-day duty cycle for forex/metals to avoid counting weekend closures as gaps.
      const totalSteps = Math.floor((latestMs - oldestMs) / step) + 1;
      const openSteps = totalSteps <= 2 ? totalSteps : Math.max(input.candleCount, Math.floor(totalSteps * (5 / 7)));
      expectedCandlesEstimate = openSteps;
      missingCandlesEstimate = Math.max(0, openSteps - input.candleCount);
    }
  }

  const reasons: string[] = [];
  let qualityState: DataQualityState = "HEALTHY";

  if (isTonDisabled) {
    qualityState = "UNAVAILABLE";
    reasons.push("TONUSDT_DISABLED");
  } else if (!enabled || !available) {
    qualityState = "UNAVAILABLE";
    reasons.push("Instrument disabled or unavailable");
  } else if (providerStatus === "unavailable") {
    qualityState = "UNAVAILABLE";
    reasons.push("Provider unavailable");
  } else if (input.candleCount === 0 || latestMs === null) {
    qualityState = "UNAVAILABLE";
    reasons.push("No completed candles stored");
  } else if (!marketClosed && dataAgeMs !== null && dataAgeMs > step * staleTol) {
    qualityState = "STALE";
    reasons.push(`Latest candle age ${Math.round(dataAgeMs / 60_000)}m exceeds stale threshold`);
  } else if (input.candleCount < minHistory) {
    qualityState = "INCOMPLETE";
    reasons.push(`Historical coverage ${input.candleCount} < ${minHistory} minimum candles`);
  } else if (!marketClosed && dataAgeMs !== null && dataAgeMs > step * 1.5) {
    qualityState = "DELAYED";
    reasons.push(`Latest candle age ${Math.round(dataAgeMs / 60_000)}m exceeds delay threshold`);
  } else if (providerStatus === "degraded") {
    qualityState = "DELAYED";
    reasons.push("Provider status degraded");
  }

  const eligibleForSignalGeneration =
    enabled &&
    available &&
    !isTonDisabled &&
    providerStatus !== "unavailable" &&
    (qualityState === "HEALTHY" || qualityState === "DELAYED") &&
    input.candleCount >= minHistory;

  return {
    symbol: input.symbol,
    provider: input.provider,
    market: input.market,
    timeframe: input.timeframe,
    enabled,
    available,
    pricePrecision: input.pricePrecision ?? 2,
    verifiedAt: input.verifiedAt ? new Date(input.verifiedAt).toISOString() : null,
    providerStatus,
    qualityState,
    latestCandleTime: latestMs !== null ? new Date(latestMs).toISOString() : null,
    oldestCandleTime: oldestMs !== null ? new Date(oldestMs).toISOString() : null,
    dataAgeMs,
    dataAgeSeconds: dataAgeMs !== null ? Math.round(dataAgeMs / 1000) : null,
    candleCount: input.candleCount,
    incompleteCount: input.incompleteCount ?? 0,
    expectedCandlesEstimate,
    missingCandlesEstimate,
    eligibleForSignalGeneration,
    reasons
  };
}
