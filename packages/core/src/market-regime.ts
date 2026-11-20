import type { Candle } from "./index.js";
import { adx, analyzeMarketStructure, atr, atrPercent, bollinger, isRangeBound, relativeVolume } from "./indicators.js";
import { computeTrendDiagnostics } from "./market-structure.js";

export type MarketRegimeLabel =
  | "TRENDING_BULLISH"
  | "TRENDING_BEARISH"
  | "RANGING"
  | "CONSOLIDATING"
  | "VOLATILITY_EXPANSION"
  | "VOLATILITY_CONTRACTION"
  | "BREAKOUT"
  | "TRANSITIONING"
  | "UNCERTAIN";

export type VolatilityState = "EXPANSION" | "NORMAL" | "CONTRACTION";

export type MarketRegimeAssessment = {
  regimeVersion: "regime-v1";
  calibrationNote: "uncalibrated_deterministic_score";
  regime: MarketRegimeLabel;
  volatilityState: VolatilityState;
  directionalBias: "BULLISH" | "BEARISH" | "NEUTRAL";
  evidenceStrength: number;
  supportingConditions: string[];
  contradictingConditions: string[];
  relevantLevels: {
    protectedHigh?: number;
    protectedLow?: number;
    rangeHigh?: number;
    rangeLow?: number;
  };
  regimeStartTimestamp: number | null;
  lastUpdatedTimestamp: number | null;
  dataQualityState: string;
  invalidationConditions: string[];
  metrics: {
    adx14: number | null;
    plusDi14: number | null;
    minusDi14: number | null;
    atrPct: number | null;
    relativeAtr: number | null;
    bbWidthRatio: number | null;
    relativeVolume: number | null;
  };
};

export function detectMarketRegime(
  candles: Candle[],
  options: { dataQualityState?: string; minBars?: number } = {}
): MarketRegimeAssessment {
  const dataQualityState = options.dataQualityState ?? "HEALTHY";
  const minBars = options.minBars ?? 60;
  const closed = candles.filter((c) => c.complete).sort((a, b) => a.closeTime - b.closeTime);
  const last = closed.at(-1);

  if (
    closed.length < minBars ||
    !last ||
    dataQualityState === "UNAVAILABLE" ||
    dataQualityState === "INVALID" ||
    dataQualityState === "STALE"
  ) {
    return {
      regimeVersion: "regime-v1",
      calibrationNote: "uncalibrated_deterministic_score",
      regime: "UNCERTAIN",
      volatilityState: "NORMAL",
      directionalBias: "NEUTRAL",
      evidenceStrength: 0,
      supportingConditions: [],
      contradictingConditions: [
        closed.length < minBars ? `Insufficient closed bars (${closed.length} < ${minBars})` : `Data quality state is ${dataQualityState}`
      ],
      relevantLevels: {},
      regimeStartTimestamp: last?.closeTime ?? null,
      lastUpdatedTimestamp: last?.closeTime ?? null,
      dataQualityState,
      invalidationConditions: ["Restore healthy closed-candle history"],
      metrics: {
        adx14: null,
        plusDi14: null,
        minusDi14: null,
        atrPct: null,
        relativeAtr: null,
        bbWidthRatio: null,
        relativeVolume: null
      }
    };
  }

  const structure = analyzeMarketStructure(closed, 2, 2);
  const trendDiag = computeTrendDiagnostics(closed, 20, 50, 14);
  const adxRes = adx(closed, 14);
  const adxVal = adxRes.adx.at(-1) ?? null;
  const plusDi = adxRes.plusDi.at(-1) ?? null;
  const minusDi = adxRes.minusDi.at(-1) ?? null;

  const atrSeries = atr(closed, 14).filter((v): v is number => v !== null && Number.isFinite(v));
  const curAtr = atrSeries.at(-1) ?? 0;
  const priorAtrs = atrSeries.slice(-21, -1);
  const avgPriorAtr = priorAtrs.length > 0 ? priorAtrs.reduce((a, b) => a + b, 0) / priorAtrs.length : curAtr;
  const relativeAtr = avgPriorAtr > 0 ? Number((curAtr / avgPriorAtr).toFixed(3)) : null;
  const curAtrPct = atrPercent(closed, 14);

  const closes = closed.map((c) => c.close);
  const bb = bollinger(closes, 20, 2);
  const bbWidths: number[] = [];
  for (let i = 0; i < closes.length; i++) {
    const u = bb.upper[i];
    const l = bb.lower[i];
    const m = bb.middle[i];
    if (u != null && l != null && m != null && m > 0) bbWidths.push((u - l) / m);
  }
  const curBbW = bbWidths.at(-1) ?? 0;
  const priorBbWs = bbWidths.slice(-21, -1);
  const avgBbW = priorBbWs.length > 0 ? priorBbWs.reduce((a, b) => a + b, 0) / priorBbWs.length : curBbW;
  const bbWidthRatio = avgBbW > 0 ? Number((curBbW / avgBbW).toFixed(3)) : null;

  const relVol = relativeVolume(closed, 20).at(-1) ?? null;
  const rangeCheck = isRangeBound(closed, 40, 4);

  const volatilityState: VolatilityState =
    (relativeAtr !== null && relativeAtr >= 1.35) || (bbWidthRatio !== null && bbWidthRatio >= 1.35)
      ? "EXPANSION"
      : (relativeAtr !== null && relativeAtr <= 0.75) || (bbWidthRatio !== null && bbWidthRatio <= 0.75)
        ? "CONTRACTION"
        : "NORMAL";

  const recentEvents = structure.events.filter((e) => e.index >= closed.length - 8);
  const recentChoch = recentEvents.filter((e) => e.type.startsWith("CHOCH")).at(-1);
  const recentBos = recentEvents.filter((e) => e.type.startsWith("BOS")).at(-1);

  const supporting: string[] = [];
  const contradicting: string[] = [];
  let regime: MarketRegimeLabel = "UNCERTAIN";
  let directionalBias: "BULLISH" | "BEARISH" | "NEUTRAL" = "NEUTRAL";
  let score = 40;

  if (recentChoch && !recentBos) {
    regime = "TRANSITIONING";
    directionalBias = recentChoch.type === "CHOCH_UP" ? "BULLISH" : "BEARISH";
    supporting.push(`Recent ${recentChoch.type} at ${recentChoch.price}`);
    contradicting.push("EMA/HTF alignment may lag structural shift");
    score = 55;
  } else if (
    volatilityState === "EXPANSION" &&
    recentBos &&
    ((recentBos.type === "BOS_UP" && last.close > last.open) || (recentBos.type === "BOS_DOWN" && last.close < last.open))
  ) {
    regime = "BREAKOUT";
    directionalBias = recentBos.type === "BOS_UP" ? "BULLISH" : "BEARISH";
    supporting.push(`Volatility expansion (relATR=${relativeAtr}) with ${recentBos.type}`);
    if (relVol !== null && relVol >= 1.2) supporting.push(`Volume confirmation (relVol=${relVol.toFixed(2)})`);
    else contradicting.push("Breakout lacks strong relative volume expansion");
    score = 68;
  } else if (
    trendDiag.alignment === "BULLISH_ALIGNED" &&
    (adxVal === null || adxVal >= 20) &&
    structure.trend !== "down"
  ) {
    regime = "TRENDING_BULLISH";
    directionalBias = "BULLISH";
    supporting.push("EMA20 > EMA50 with positive slope", `ADX=${adxVal?.toFixed(1) ?? "n/a"}`);
    if (structure.trend === "up") supporting.push("Swing structure HH/HL");
    else contradicting.push("Swing structure not yet confirming HH/HL");
    score = structure.trend === "up" ? 80 : 62;
  } else if (
    trendDiag.alignment === "BEARISH_ALIGNED" &&
    (adxVal === null || adxVal >= 20) &&
    structure.trend !== "up"
  ) {
    regime = "TRENDING_BEARISH";
    directionalBias = "BEARISH";
    supporting.push("EMA20 < EMA50 with negative slope", `ADX=${adxVal?.toFixed(1) ?? "n/a"}`);
    if (structure.trend === "down") supporting.push("Swing structure LH/LL");
    else contradicting.push("Swing structure not yet confirming LH/LL");
    score = structure.trend === "down" ? 80 : 62;
  } else if (volatilityState === "CONTRACTION" && rangeCheck.isRange) {
    regime = "CONSOLIDATING";
    supporting.push(`Volatility contraction (bbRatio=${bbWidthRatio}, relATR=${relativeAtr}) inside ${rangeCheck.widthPct.toFixed(2)}% range`);
    score = 65;
  } else if (volatilityState === "EXPANSION") {
    regime = "VOLATILITY_EXPANSION";
    supporting.push(`Elevated volatility (relATR=${relativeAtr}, bbRatio=${bbWidthRatio})`);
    contradicting.push("Directional trend alignment not established");
    score = 55;
  } else if (volatilityState === "CONTRACTION") {
    regime = "VOLATILITY_CONTRACTION";
    supporting.push(`Compressed volatility (relATR=${relativeAtr}, bbRatio=${bbWidthRatio})`);
    score = 55;
  } else if (rangeCheck.isRange || (adxVal !== null && adxVal < 20)) {
    regime = "RANGING";
    supporting.push(`Bounded range (${rangeCheck.low} - ${rangeCheck.high})`, `ADX=${adxVal?.toFixed(1) ?? "n/a"}`);
    score = 60;
  } else {
    regime = "TRANSITIONING";
    contradicting.push("Mixed EMA alignment, ADX, and swing structure");
    score = 40;
  }

  const invalidationConditions: string[] = [];
  if (structure.protectedHigh) invalidationConditions.push(`Close above protected high ${structure.protectedHigh.price}`);
  if (structure.protectedLow) invalidationConditions.push(`Close below protected low ${structure.protectedLow.price}`);

  const lastStructEvent = structure.events.at(-1);
  return {
    regimeVersion: "regime-v1",
    calibrationNote: "uncalibrated_deterministic_score",
    regime,
    volatilityState,
    directionalBias,
    evidenceStrength: Math.max(0, Math.min(100, Math.round(score))),
    supportingConditions: supporting,
    contradictingConditions: contradicting,
    relevantLevels: {
      ...(structure.protectedHigh ? { protectedHigh: structure.protectedHigh.price } : {}),
      ...(structure.protectedLow ? { protectedLow: structure.protectedLow.price } : {}),
      ...(rangeCheck.high > 0 ? { rangeHigh: rangeCheck.high, rangeLow: rangeCheck.low } : {})
    },
    regimeStartTimestamp: lastStructEvent?.confirmedAtTime ?? last.closeTime,
    lastUpdatedTimestamp: last.closeTime,
    dataQualityState,
    invalidationConditions,
    metrics: {
      adx14: adxVal !== null ? Number(adxVal.toFixed(2)) : null,
      plusDi14: plusDi !== null ? Number(plusDi.toFixed(2)) : null,
      minusDi14: minusDi !== null ? Number(minusDi.toFixed(2)) : null,
      atrPct: curAtrPct !== null ? Number(curAtrPct.toFixed(4)) : null,
      relativeAtr,
      bbWidthRatio,
      relativeVolume: relVol !== null ? Number(relVol.toFixed(3)) : null
    }
  };
}
