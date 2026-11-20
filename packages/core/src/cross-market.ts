import { onlyClosedCandles, type Candle, type Direction } from "./index.js";

export type CorrelationStability = "STABLE" | "MODERATE_DRIFT" | "UNSTABLE" | "INSUFFICIENT_SAMPLE";

export type CrossMarketRelationship = {
  crossMarketVersion: "xmk-v1";
  symbolA: string;
  symbolB: string;
  timeframe: string;
  method: "pearson_and_spearman_log_returns";
  observationWindowBars: number;
  sampleSize: number;
  pearsonCorrelation: number | null;
  spearmanCorrelation: number | null;
  rollingCorrelationRecent: number | null;
  rollingCorrelationPrior: number | null;
  correlationDrift: number | null;
  stability: CorrelationStability;
  relativeStrengthPct: number | null;
  confidenceLimitations: string[];
  lastUpdatedTimestamp: number | null;
};

export type AdvisoryExposureWarning = {
  exposureScope: "HYPOTHETICAL_SIGNAL_EXPOSURE_ONLY";
  actualUserAccountExposureKnown: false;
  warningType: "CRYPTO_DIRECTIONAL_CLUSTER" | "USD_MACRO_CLUSTER" | "CROSS_MARKET_VOLATILITY_SHOCK";
  severity: "moderate" | "elevated";
  affectedSymbols: string[];
  message: string;
};

export function pearsonCorrelation(xs: number[], ys: number[]): number | null {
  if (xs.length !== ys.length || xs.length < 3) return null;
  const n = xs.length;
  const meanX = xs.reduce((a, b) => a + b, 0) / n;
  const meanY = ys.reduce((a, b) => a + b, 0) / n;
  let num = 0;
  let denX = 0;
  let denY = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i]! - meanX;
    const dy = ys[i]! - meanY;
    num += dx * dy;
    denX += dx * dx;
    denY += dy * dy;
  }
  const den = Math.sqrt(denX * denY);
  if (den <= 0 || !Number.isFinite(den)) return null;
  return Number(Math.max(-1, Math.min(1, num / den)).toFixed(4));
}

function averageRanks(values: number[]): number[] {
  const indexed = values.map((v, i) => ({ v, i })).sort((a, b) => a.v - b.v);
  const ranks = new Array<number>(values.length);
  let i = 0;
  while (i < indexed.length) {
    let j = i;
    while (j + 1 < indexed.length && indexed[j + 1]!.v === indexed[i]!.v) j++;
    const avgRank = (i + j) / 2 + 1;
    for (let k = i; k <= j; k++) ranks[indexed[k]!.i] = avgRank;
    i = j + 1;
  }
  return ranks;
}

export function spearmanCorrelation(xs: number[], ys: number[]): number | null {
  if (xs.length !== ys.length || xs.length < 3) return null;
  return pearsonCorrelation(averageRanks(xs), averageRanks(ys));
}

export function analyzePairRelationship(input: {
  symbolA: string;
  candlesA: Candle[];
  symbolB: string;
  candlesB: Candle[];
  timeframe: string;
  windowBars?: number;
  minSampleSize?: number;
}): CrossMarketRelationship {
  const windowBars = input.windowBars ?? 60;
  const minSampleSize = input.minSampleSize ?? 20;

  const closedA = onlyClosedCandles(input.candlesA);
  const closedB = onlyClosedCandles(input.candlesB);
  const mapB = new Map<number, Candle>(closedB.map((c) => [c.closeTime, c]));

  const aligned: Array<{ time: number; closeA: number; closeB: number }> = [];
  for (const cA of closedA) {
    const cB = mapB.get(cA.closeTime);
    if (cB && cA.close > 0 && cB.close > 0) {
      aligned.push({ time: cA.closeTime, closeA: cA.close, closeB: cB.close });
    }
  }

  const sliced = aligned.slice(-(windowBars + 1));
  const retA: number[] = [];
  const retB: number[] = [];
  for (let i = 1; i < sliced.length; i++) {
    retA.push(Math.log(sliced[i]!.closeA / sliced[i - 1]!.closeA));
    retB.push(Math.log(sliced[i]!.closeB / sliced[i - 1]!.closeB));
  }

  const sampleSize = retA.length;
  const lastTime = sliced.at(-1)?.time ?? null;
  const limitations: string[] = [
    "Correlation measures historical co-movement over synchronized bars and does not imply causation or predictive edge."
  ];

  if (sampleSize < minSampleSize) {
    limitations.push(`Insufficient synchronized return observations (${sampleSize} < ${minSampleSize}).`);
    return {
      crossMarketVersion: "xmk-v1",
      symbolA: input.symbolA,
      symbolB: input.symbolB,
      timeframe: input.timeframe,
      method: "pearson_and_spearman_log_returns",
      observationWindowBars: windowBars,
      sampleSize,
      pearsonCorrelation: null,
      spearmanCorrelation: null,
      rollingCorrelationRecent: null,
      rollingCorrelationPrior: null,
      correlationDrift: null,
      stability: "INSUFFICIENT_SAMPLE",
      relativeStrengthPct: null,
      confidenceLimitations: limitations,
      lastUpdatedTimestamp: lastTime
    };
  }

  const pearson = pearsonCorrelation(retA, retB);
  const spearman = spearmanCorrelation(retA, retB);
  const half = Math.floor(sampleSize / 2);
  const priorCorr = pearsonCorrelation(retA.slice(0, half), retB.slice(0, half));
  const recentCorr = pearsonCorrelation(retA.slice(half), retB.slice(half));
  const drift =
    priorCorr !== null && recentCorr !== null ? Number(Math.abs(recentCorr - priorCorr).toFixed(4)) : null;

  let stability: CorrelationStability = "STABLE";
  if (drift === null) stability = "INSUFFICIENT_SAMPLE";
  else if (drift >= 0.35) {
    stability = "UNSTABLE";
    limitations.push(`High correlation regime drift (${drift}) between first and second half of window.`);
  } else if (drift >= 0.15) {
    stability = "MODERATE_DRIFT";
  }

  const cumRetA = ((sliced.at(-1)!.closeA - sliced[0]!.closeA) / sliced[0]!.closeA) * 100;
  const cumRetB = ((sliced.at(-1)!.closeB - sliced[0]!.closeB) / sliced[0]!.closeB) * 100;
  const relativeStrengthPct = Number((cumRetA - cumRetB).toFixed(4));

  return {
    crossMarketVersion: "xmk-v1",
    symbolA: input.symbolA,
    symbolB: input.symbolB,
    timeframe: input.timeframe,
    method: "pearson_and_spearman_log_returns",
    observationWindowBars: windowBars,
    sampleSize,
    pearsonCorrelation: pearson,
    spearmanCorrelation: spearman,
    rollingCorrelationRecent: recentCorr,
    rollingCorrelationPrior: priorCorr,
    correlationDrift: drift,
    stability,
    relativeStrengthPct,
    confidenceLimitations: limitations,
    lastUpdatedTimestamp: lastTime
  };
}

export function assessAdvisoryExposure(
  hypotheticalSignals: Array<{ symbol: string; market: "crypto_perpetual" | "forex"; direction: Direction; volatilityShock?: boolean }>
): AdvisoryExposureWarning[] {
  const warnings: AdvisoryExposureWarning[] = [];

  for (const dir of ["LONG", "SHORT"] as const) {
    const cryptoGroup = hypotheticalSignals.filter((s) => s.market === "crypto_perpetual" && s.direction === dir);
    if (cryptoGroup.length >= 3) {
      warnings.push({
        exposureScope: "HYPOTHETICAL_SIGNAL_EXPOSURE_ONLY",
        actualUserAccountExposureKnown: false,
        warningType: "CRYPTO_DIRECTIONAL_CLUSTER",
        severity: cryptoGroup.length >= 5 ? "elevated" : "moderate",
        affectedSymbols: [...new Set(cryptoGroup.map((s) => s.symbol))],
        message: `${cryptoGroup.length} hypothetical crypto ${dir} signals share broad BTC/crypto beta exposure.`
      });
    }
  }

  // USD macro exposure: LONG EUR_USD/GBP_USD/XAU_USD or SHORT USD_JPY = short-USD view; opposite = long-USD view
  const usdShortView = hypotheticalSignals.filter(
    (s) =>
      ((s.symbol === "EUR_USD" || s.symbol === "GBP_USD" || s.symbol === "XAU_USD") && s.direction === "LONG") ||
      (s.symbol === "USD_JPY" && s.direction === "SHORT")
  );
  if (usdShortView.length >= 2) {
    warnings.push({
      exposureScope: "HYPOTHETICAL_SIGNAL_EXPOSURE_ONLY",
      actualUserAccountExposureKnown: false,
      warningType: "USD_MACRO_CLUSTER",
      severity: "moderate",
      affectedSymbols: [...new Set(usdShortView.map((s) => s.symbol))],
      message: `${usdShortView.length} hypothetical forex/metal signals express overlapping short-USD macro exposure.`
    });
  }

  const shockSymbols = hypotheticalSignals.filter((s) => s.volatilityShock).map((s) => s.symbol);
  if (shockSymbols.length >= 2) {
    warnings.push({
      exposureScope: "HYPOTHETICAL_SIGNAL_EXPOSURE_ONLY",
      actualUserAccountExposureKnown: false,
      warningType: "CROSS_MARKET_VOLATILITY_SHOCK",
      severity: "elevated",
      affectedSymbols: [...new Set(shockSymbols)],
      message: `Simultaneous volatility expansion observed across ${shockSymbols.length} instruments.`
    });
  }

  return warnings;
}
