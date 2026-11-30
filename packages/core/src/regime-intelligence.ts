import {
  donchianAdxSeries,
  donchianAtrSeries,
  donchianEmaSeries,
  type DonchianSanitizedBar
} from "./donchian-swing.js";

export type CanonicalRegimeLabel =
  | "STRONG_UPTREND"
  | "STRONG_DOWNTREND"
  | "WEAK_UPTREND"
  | "WEAK_DOWNTREND"
  | "RANGE_BOUND"
  | "HIGH_VOLATILITY"
  | "LOW_VOLATILITY_COMPRESSION"
  | "VOLATILITY_EXPANSION"
  | "TREND_TRANSITION"
  | "UNCLASSIFIED";

export type RegimeFeatureSnapshot = {
  openTime: number;
  adx14: number;
  atr14: number;
  atrPct: number;
  relativeAtr: number;
  emaSeparationPct: number;
  emaFastSlopePct: number;
  donchianWidthPct: number;
  realizedVolPct: number;
  momentumRoc10Pct: number;
  htfAligned: boolean | null;
};

export type RegimeClassificationPoint = {
  openTime: number;
  rawRegime: CanonicalRegimeLabel;
  stableRegime: CanonicalRegimeLabel;
  transitionDetected: boolean;
  confidence: number; // 0..1
  features: RegimeFeatureSnapshot;
};

export type RegimeClassificationSeries = {
  symbol: string;
  timeframe: string;
  points: RegimeClassificationPoint[];
  latestRegime: CanonicalRegimeLabel;
  switchCount: number;
  distribution: Record<CanonicalRegimeLabel, number>;
};

const ALL_REGIMES: readonly CanonicalRegimeLabel[] = [
  "STRONG_UPTREND",
  "STRONG_DOWNTREND",
  "WEAK_UPTREND",
  "WEAK_DOWNTREND",
  "RANGE_BOUND",
  "HIGH_VOLATILITY",
  "LOW_VOLATILITY_COMPRESSION",
  "VOLATILITY_EXPANSION",
  "TREND_TRANSITION",
  "UNCLASSIFIED"
];

export function classifyMarketRegimes(input: {
  symbol: string;
  timeframe: string;
  bars: readonly DonchianSanitizedBar[];
  htfBiasSeries?: readonly (1 | -1 | 0)[];
  minPersistenceBars?: number;
}): RegimeClassificationSeries {
  const { bars } = input;
  const n = bars.length;
  const dist = Object.fromEntries(ALL_REGIMES.map((r) => [r, 0])) as Record<CanonicalRegimeLabel, number>;
  if (n < 60) {
    return {
      symbol: input.symbol,
      timeframe: input.timeframe,
      points: [],
      latestRegime: "UNCLASSIFIED",
      switchCount: 0,
      distribution: dist
    };
  }

  const closes = bars.map((b) => b.close);
  const ema20 = donchianEmaSeries(closes, 20);
  const ema50 = donchianEmaSeries(closes, 50);
  const atr = donchianAtrSeries(bars, 14);
  const adx = donchianAdxSeries(bars, 14);
  const minPersist = input.minPersistenceBars ?? 2;

  const points: RegimeClassificationPoint[] = [];
  let stableRegime: CanonicalRegimeLabel = "UNCLASSIFIED";
  let pendingRegime: CanonicalRegimeLabel = "UNCLASSIFIED";
  let pendingStreak = 0;
  let switchCount = 0;

  for (let i = 55; i < n; i++) {
    const b = bars[i]!;
    const a = atr[i]!;
    const atrPct = b.close > 0 ? (a / b.close) * 100 : 0;

    let atrSum = 0;
    for (let k = i - 49; k <= i; k++) atrSum += atr[k]!;
    const atrSma50 = atrSum / 50;
    const relativeAtr = atrSma50 > 0 ? a / atrSma50 : 1.0;

    const emaSepPct = ema50[i]! > 0 ? ((ema20[i]! - ema50[i]!) / ema50[i]!) * 100 : 0;
    const emaSlopePct = ema20[i - 3]! > 0 ? ((ema20[i]! - ema20[i - 3]!) / ema20[i - 3]!) * 100 : 0;

    let donHi = -Infinity;
    let donLo = Infinity;
    for (let k = i - 20; k < i; k++) {
      if (bars[k]!.high > donHi) donHi = bars[k]!.high;
      if (bars[k]!.low < donLo) donLo = bars[k]!.low;
    }
    const donWidthPct = b.close > 0 ? ((donHi - donLo) / b.close) * 100 : 0;

    let retSq = 0;
    for (let k = i - 19; k <= i; k++) {
      const r = bars[k - 1]!.close > 0 ? Math.log(bars[k]!.close / bars[k - 1]!.close) : 0;
      retSq += r * r;
    }
    const realizedVolPct = Math.sqrt(retSq / 20) * 100;
    const momRoc10 = closes[i - 10]! > 0 ? ((b.close - closes[i - 10]!) / closes[i - 10]!) * 100 : 0;
    const htfBias = input.htfBiasSeries?.[i];
    const htfAligned = htfBias !== undefined ? (emaSepPct >= 0 ? htfBias === 1 : htfBias === -1) : null;

    let rawRegime: CanonicalRegimeLabel = "UNCLASSIFIED";
    const crossedEma =
      (ema20[i - 1]! <= ema50[i - 1]! && ema20[i]! > ema50[i]!) ||
      (ema20[i - 1]! >= ema50[i - 1]! && ema20[i]! < ema50[i]!);

    if (relativeAtr >= 1.8 && realizedVolPct >= 3.5) {
      rawRegime = "HIGH_VOLATILITY";
    } else if (relativeAtr >= 1.35 && Math.abs(momRoc10) >= 3.0) {
      rawRegime = "VOLATILITY_EXPANSION";
    } else if (relativeAtr <= 0.72 && adx[i]! < 18) {
      rawRegime = "LOW_VOLATILITY_COMPRESSION";
    } else if (crossedEma) {
      rawRegime = "TREND_TRANSITION";
    } else if (adx[i]! >= 25 && emaSepPct > 0.5 && emaSlopePct > 0) {
      rawRegime = "STRONG_UPTREND";
    } else if (adx[i]! >= 25 && emaSepPct < -0.5 && emaSlopePct < 0) {
      rawRegime = "STRONG_DOWNTREND";
    } else if (adx[i]! >= 18 && emaSepPct > 0) {
      rawRegime = "WEAK_UPTREND";
    } else if (adx[i]! >= 18 && emaSepPct < 0) {
      rawRegime = "WEAK_DOWNTREND";
    } else if (adx[i]! < 18) {
      rawRegime = "RANGE_BOUND";
    }

    let transitionDetected = false;
    if (stableRegime === "UNCLASSIFIED") {
      stableRegime = rawRegime;
    } else if (rawRegime !== stableRegime) {
      if (rawRegime === pendingRegime) {
        pendingStreak += 1;
      } else {
        pendingRegime = rawRegime;
        pendingStreak = 1;
      }
      if (pendingStreak >= minPersist) {
        stableRegime = rawRegime;
        pendingStreak = 0;
        switchCount += 1;
        transitionDetected = true;
      }
    } else {
      pendingRegime = stableRegime;
      pendingStreak = 0;
    }

    dist[stableRegime] += 1;
    const confidence = Math.min(1, Math.max(0.2, adx[i]! / 40));

    points.push({
      openTime: b.openTime,
      rawRegime,
      stableRegime,
      transitionDetected,
      confidence: Number(confidence.toFixed(4)),
      features: {
        openTime: b.openTime,
        adx14: adx[i]!,
        atr14: a,
        atrPct,
        relativeAtr,
        emaSeparationPct: emaSepPct,
        emaFastSlopePct: emaSlopePct,
        donchianWidthPct: donWidthPct,
        realizedVolPct,
        momentumRoc10Pct: momRoc10,
        htfAligned
      }
    });
  }

  return {
    symbol: input.symbol,
    timeframe: input.timeframe,
    points,
    latestRegime: stableRegime,
    switchCount,
    distribution: dist
  };
}

/**
 * Evaluate independent predictive separation of regime features against forward bar returns.
 */
export function evaluateRegimeFeatureUsefulness(
  bars: readonly DonchianSanitizedBar[],
  classification: RegimeClassificationSeries,
  horizonBars = 5
): Record<string, { highBucketMeanAbsReturnPct: number; lowBucketMeanAbsReturnPct: number; separationPct: number }> {
  const byTime = new Map<number, number>();
  for (let i = 0; i + horizonBars < bars.length; i++) {
    const fwdAbsRet = Math.abs((bars[i + horizonBars]!.close - bars[i]!.close) / bars[i]!.close) * 100;
    byTime.set(bars[i]!.openTime, fwdAbsRet);
  }
  const paired = classification.points
    .map((p) => ({ p, fwd: byTime.get(p.openTime) }))
    .filter((x): x is { p: RegimeClassificationPoint; fwd: number } => x.fwd !== undefined);

  if (paired.length < 10) return {};

  const evalMetric = (getter: (f: RegimeFeatureSnapshot) => number) => {
    const sorted = [...paired].sort((a, b) => getter(a.p.features) - getter(b.p.features));
    const mid = Math.floor(sorted.length / 2);
    const lo = sorted.slice(0, mid).map((x) => x.fwd);
    const hi = sorted.slice(mid).map((x) => x.fwd);
    const mean = (xs: number[]) => (xs.length > 0 ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
    const loM = mean(lo);
    const hiM = mean(hi);
    return {
      highBucketMeanAbsReturnPct: Number(hiM.toFixed(4)),
      lowBucketMeanAbsReturnPct: Number(loM.toFixed(4)),
      separationPct: Number((hiM - loM).toFixed(4))
    };
  };

  return {
    adx14: evalMetric((f) => f.adx14),
    relativeAtr: evalMetric((f) => f.relativeAtr),
    donchianWidthPct: evalMetric((f) => f.donchianWidthPct),
    realizedVolPct: evalMetric((f) => f.realizedVolPct)
  };
}
