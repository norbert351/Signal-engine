import { ema, type Candle } from "./index.js";
import { adx, analyzeMarketStructure, atr, atrPercent, bollinger, isRangeBound, relativeVolume } from "./indicators.js";
import { computeTrendDiagnostics } from "./market-structure.js";
import { deterministicHexHash } from "./news-intelligence.js";

export const REGIME_ENGINE_V2_VERSION = "regime-v2" as const;

export type RegimeTrendState =
  | "STRONG_UPTREND"
  | "WEAK_UPTREND"
  | "STRONG_DOWNTREND"
  | "WEAK_DOWNTREND"
  | "RANGING"
  | "TRANSITIONING";

export type RegimeVolatilityState = "VERY_LOW" | "LOW" | "NORMAL" | "HIGH" | "EXTREME";

export type RegimeStructureState =
  | "BULLISH_STRUCTURE"
  | "BEARISH_STRUCTURE"
  | "RANGE_STRUCTURE"
  | "STRUCTURE_TRANSITION"
  | "STRUCTURE_INVALIDATED";

export type RegimeParticipationState =
  | "BROAD_MARKET_ALIGNMENT"
  | "MIXED_MARKET_PARTICIPATION"
  | "WEAK_MARKET_PARTICIPATION"
  | "MARKET_WIDE_STRESS";

export type MarketRegimeSnapshotV2 = {
  snapshotKey: string;
  instrument: string;
  timeframe: string;
  evaluationTimestamp: number;
  regimeVersion: typeof REGIME_ENGINE_V2_VERSION;
  inputCandleTimestamps: {
    firstOpenTime: number | null;
    lastCloseTime: number | null;
    candleCount: number;
  };
  trendState: RegimeTrendState;
  volatilityState: RegimeVolatilityState;
  structureState: RegimeStructureState;
  participationState: RegimeParticipationState;
  indicators: {
    adx14: number | null;
    plusDi14: number | null;
    minusDi14: number | null;
    ema20: number | null;
    ema50: number | null;
    emaSpreadPct: number | null;
    atr14: number | null;
    atrPct: number | null;
    relativeAtr: number | null;
    bbWidthRatio: number | null;
    relativeVolume: number | null;
  };
  evidenceStrength: number;
  missingDataWarnings: string[];
};

export function detectMarketRegimeV2(input: {
  instrument: string;
  timeframe: string;
  candles: Candle[];
  evaluationTimestamp: number;
  dataQualityState?: string;
  minBars?: number;
  peerDirectionalAlignmentPct?: number | null;
  marketWideExtremeVolCount?: number | null;
}): MarketRegimeSnapshotV2 {
  const minBars = input.minBars ?? 60;
  const dq = input.dataQualityState ?? "HEALTHY";
  const warnings: string[] = [];

  // Strict causal filtering: only complete candles closed at or before evaluationTimestamp
  const futureCount = input.candles.filter((c) => c.closeTime > input.evaluationTimestamp).length;
  if (futureCount > 0) {
    warnings.push(`Rejected ${futureCount} future/unclosed candle(s) beyond evaluationTimestamp`);
  }
  const incompleteCount = input.candles.filter((c) => !c.complete && c.closeTime <= input.evaluationTimestamp).length;
  if (incompleteCount > 0) {
    warnings.push(`Rejected ${incompleteCount} incomplete candle(s)`);
  }

  const closed = input.candles
    .filter((c) => c.complete && c.closeTime <= input.evaluationTimestamp)
    .sort((a, b) => a.openTime - b.openTime);

  const deduped: Candle[] = [];
  let lastOpen = -1;
  for (const c of closed) {
    if (c.openTime === lastOpen) continue;
    lastOpen = c.openTime;
    deduped.push(c);
  }

  const firstOpenTime = deduped[0]?.openTime ?? null;
  const lastCloseTime = deduped.at(-1)?.closeTime ?? null;
  const snapshotKey = `reg_${deterministicHexHash(
    `${input.instrument}|${input.timeframe}|${input.evaluationTimestamp}|${REGIME_ENGINE_V2_VERSION}`
  ).slice(0, 28)}`;

  if (deduped.length < minBars || dq === "UNAVAILABLE" || dq === "INVALID" || dq === "STALE") {
    warnings.push(
      deduped.length < minBars ? `Insufficient closed bars (${deduped.length} < ${minBars})` : `Data quality is ${dq}`
    );
    return {
      snapshotKey,
      instrument: input.instrument,
      timeframe: input.timeframe,
      evaluationTimestamp: input.evaluationTimestamp,
      regimeVersion: REGIME_ENGINE_V2_VERSION,
      inputCandleTimestamps: { firstOpenTime, lastCloseTime, candleCount: deduped.length },
      trendState: "TRANSITIONING",
      volatilityState: "NORMAL",
      structureState: "RANGE_STRUCTURE",
      participationState: "WEAK_MARKET_PARTICIPATION",
      indicators: {
        adx14: null,
        plusDi14: null,
        minusDi14: null,
        ema20: null,
        ema50: null,
        emaSpreadPct: null,
        atr14: null,
        atrPct: null,
        relativeAtr: null,
        bbWidthRatio: null,
        relativeVolume: null
      },
      evidenceStrength: 0,
      missingDataWarnings: warnings
    };
  }

  const last = deduped[deduped.length - 1]!;
  const closes = deduped.map((c) => c.close);
  const ema20Val = ema(closes, 20).at(-1) ?? null;
  const ema50Val = ema(closes, 50).at(-1) ?? null;
  const emaSpreadPct =
    ema20Val !== null && ema50Val !== null && ema50Val > 0 ? ((ema20Val - ema50Val) / ema50Val) * 100 : null;

  const adxRes = adx(deduped, 14);
  const adx14 = adxRes.adx.at(-1) ?? null;
  const plusDi14 = adxRes.plusDi.at(-1) ?? null;
  const minusDi14 = adxRes.minusDi.at(-1) ?? null;

  const atrSeries = atr(deduped, 14).filter((v): v is number => v !== null && Number.isFinite(v));
  const atr14 = atrSeries.at(-1) ?? null;
  const priorAtrs = atrSeries.slice(-21, -1);
  const avgPriorAtr = priorAtrs.length > 0 ? priorAtrs.reduce((a, b) => a + b, 0) / priorAtrs.length : atr14 ?? 0;
  const relativeAtr = atr14 !== null && avgPriorAtr > 0 ? atr14 / avgPriorAtr : null;
  const curAtrPct = atrPercent(deduped, 14);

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
  const bbWidthRatio = avgBbW > 0 ? curBbW / avgBbW : null;

  const relVol = relativeVolume(deduped, 20).at(-1) ?? null;
  const trendDiag = computeTrendDiagnostics(deduped, 20, 50, 14);
  const structure = analyzeMarketStructure(deduped, 2, 2);
  const rangeCheck = isRangeBound(deduped, 40, 4);

  // 1. Trend state
  let trendState: RegimeTrendState = "TRANSITIONING";
  const adxEff = adx14 ?? 0;
  if (rangeCheck.isRange && Math.abs(emaSpreadPct ?? 0) < 0.35 && adxEff < 18) {
    trendState = "RANGING";
  } else if (trendDiag.alignment === "BULLISH_ALIGNED") {
    trendState = adxEff >= 25 && (plusDi14 ?? 0) > (minusDi14 ?? 0) ? "STRONG_UPTREND" : "WEAK_UPTREND";
  } else if (trendDiag.alignment === "BEARISH_ALIGNED") {
    trendState = adxEff >= 25 && (minusDi14 ?? 0) > (plusDi14 ?? 0) ? "STRONG_DOWNTREND" : "WEAK_DOWNTREND";
  } else if (adxEff < 15) {
    trendState = "RANGING";
  } else {
    trendState = "TRANSITIONING";
  }

  // 2. Volatility state (5-tier)
  let volatilityState: RegimeVolatilityState = "NORMAL";
  const rAtr = relativeAtr ?? 1.0;
  if (rAtr >= 1.65 || (curAtrPct !== null && curAtrPct >= 4.5)) volatilityState = "EXTREME";
  else if (rAtr >= 1.25 || (bbWidthRatio !== null && bbWidthRatio >= 1.35)) volatilityState = "HIGH";
  else if (rAtr <= 0.65 || (curAtrPct !== null && curAtrPct <= 0.35)) volatilityState = "VERY_LOW";
  else if (rAtr <= 0.85 || (bbWidthRatio !== null && bbWidthRatio <= 0.75)) volatilityState = "LOW";

  // 3. Structure state
  const recentEvents = structure.events.filter((e) => e.index >= deduped.length - 6);
  const recentChoch = recentEvents.some((e) => e.type.startsWith("CHOCH"));
  const recentBos = recentEvents.some((e) => e.type.startsWith("BOS"));
  let structureState: RegimeStructureState = "RANGE_STRUCTURE";
  if (
    (structure.trend === "up" && structure.protectedLow && last.close < structure.protectedLow.price) ||
    (structure.trend === "down" && structure.protectedHigh && last.close > structure.protectedHigh.price)
  ) {
    structureState = "STRUCTURE_INVALIDATED";
  } else if (recentChoch && !recentBos) {
    structureState = "STRUCTURE_TRANSITION";
  } else if (structure.trend === "up") {
    structureState = "BULLISH_STRUCTURE";
  } else if (structure.trend === "down") {
    structureState = "BEARISH_STRUCTURE";
  }

  // 4. Participation state
  let participationState: RegimeParticipationState = "MIXED_MARKET_PARTICIPATION";
  if ((input.marketWideExtremeVolCount ?? 0) >= 5 || volatilityState === "EXTREME") {
    participationState = "MARKET_WIDE_STRESS";
  } else if (input.peerDirectionalAlignmentPct !== undefined && input.peerDirectionalAlignmentPct !== null) {
    if (input.peerDirectionalAlignmentPct >= 70) participationState = "BROAD_MARKET_ALIGNMENT";
    else if (input.peerDirectionalAlignmentPct < 40) participationState = "WEAK_MARKET_PARTICIPATION";
  } else if (relVol !== null && relVol < 0.7) {
    participationState = "WEAK_MARKET_PARTICIPATION";
  } else if (relVol !== null && relVol >= 1.2) {
    participationState = "BROAD_MARKET_ALIGNMENT";
  }

  let evidenceStrength = 50;
  if (trendState === "STRONG_UPTREND" || trendState === "STRONG_DOWNTREND") evidenceStrength += 25;
  else if (trendState === "WEAK_UPTREND" || trendState === "WEAK_DOWNTREND") evidenceStrength += 10;
  if (
    (trendState.includes("UPTREND") && structureState === "BULLISH_STRUCTURE") ||
    (trendState.includes("DOWNTREND") && structureState === "BEARISH_STRUCTURE")
  ) {
    evidenceStrength += 15;
  }
  if (structureState === "STRUCTURE_TRANSITION" || structureState === "STRUCTURE_INVALIDATED") evidenceStrength -= 15;

  return {
    snapshotKey,
    instrument: input.instrument,
    timeframe: input.timeframe,
    evaluationTimestamp: input.evaluationTimestamp,
    regimeVersion: REGIME_ENGINE_V2_VERSION,
    inputCandleTimestamps: { firstOpenTime, lastCloseTime, candleCount: deduped.length },
    trendState,
    volatilityState,
    structureState,
    participationState,
    indicators: {
      adx14: adx14 !== null ? Number(adx14.toFixed(2)) : null,
      plusDi14: plusDi14 !== null ? Number(plusDi14.toFixed(2)) : null,
      minusDi14: minusDi14 !== null ? Number(minusDi14.toFixed(2)) : null,
      ema20: ema20Val !== null ? Number(ema20Val.toFixed(6)) : null,
      ema50: ema50Val !== null ? Number(ema50Val.toFixed(6)) : null,
      emaSpreadPct: emaSpreadPct !== null ? Number(emaSpreadPct.toFixed(4)) : null,
      atr14: atr14 !== null ? Number(atr14.toFixed(6)) : null,
      atrPct: curAtrPct !== null ? Number(curAtrPct.toFixed(4)) : null,
      relativeAtr: relativeAtr !== null ? Number(relativeAtr.toFixed(3)) : null,
      bbWidthRatio: bbWidthRatio !== null ? Number(bbWidthRatio.toFixed(3)) : null,
      relativeVolume: relVol !== null ? Number(relVol.toFixed(3)) : null
    },
    evidenceStrength: Math.max(0, Math.min(100, Math.round(evidenceStrength))),
    missingDataWarnings: warnings
  };
}

export type RegimeTransitionRecord = {
  instrument: string;
  timeframe: string;
  timestamp: number;
  dimension: "trend" | "volatility" | "structure";
  fromState: string;
  toState: string;
  durationInPriorBars: number;
};

export type RegimeStabilityReport = {
  totalSnapshots: number;
  trendTransitionCount: number;
  trendTransitionsPer100Bars: number;
  avgTrendDurationBars: number;
  falseTrendTransitions: number;
  falseTrendTransitionRatePct: number;
  timeSpentPctByTrend: Record<string, number>;
  timeSpentPctByVolatility: Record<string, number>;
  timeSpentPctByStructure: Record<string, number>;
  transitions: RegimeTransitionRecord[];
};

export function analyzeRegimeSeriesStability(snapshots: MarketRegimeSnapshotV2[]): RegimeStabilityReport {
  const ordered = [...snapshots].sort((a, b) => a.evaluationTimestamp - b.evaluationTimestamp);
  const n = ordered.length;
  if (n === 0) {
    return {
      totalSnapshots: 0,
      trendTransitionCount: 0,
      trendTransitionsPer100Bars: 0,
      avgTrendDurationBars: 0,
      falseTrendTransitions: 0,
      falseTrendTransitionRatePct: 0,
      timeSpentPctByTrend: {},
      timeSpentPctByVolatility: {},
      timeSpentPctByStructure: {},
      transitions: []
    };
  }

  const trendCounts: Record<string, number> = {};
  const volCounts: Record<string, number> = {};
  const structCounts: Record<string, number> = {};
  const transitions: RegimeTransitionRecord[] = [];

  let runStartIdx = 0;
  const trendRuns: Array<{ state: string; bars: number }> = [];

  for (let i = 0; i < n; i++) {
    const s = ordered[i]!;
    trendCounts[s.trendState] = (trendCounts[s.trendState] ?? 0) + 1;
    volCounts[s.volatilityState] = (volCounts[s.volatilityState] ?? 0) + 1;
    structCounts[s.structureState] = (structCounts[s.structureState] ?? 0) + 1;

    if (i > 0) {
      const prev = ordered[i - 1]!;
      if (s.trendState !== prev.trendState) {
        const dur = i - runStartIdx;
        trendRuns.push({ state: prev.trendState, bars: dur });
        transitions.push({
          instrument: s.instrument,
          timeframe: s.timeframe,
          timestamp: s.evaluationTimestamp,
          dimension: "trend",
          fromState: prev.trendState,
          toState: s.trendState,
          durationInPriorBars: dur
        });
        runStartIdx = i;
      }
    }
  }
  trendRuns.push({ state: ordered[n - 1]!.trendState, bars: n - runStartIdx });

  let falseTrendTransitions = 0;
  for (let i = 1; i < trendRuns.length - 1; i++) {
    if (trendRuns[i]!.bars <= 3 && trendRuns[i - 1]!.state === trendRuns[i + 1]!.state) {
      falseTrendTransitions += 1;
    }
  }

  const toPct = (counts: Record<string, number>) =>
    Object.fromEntries(Object.entries(counts).map(([k, v]) => [k, Number(((v / n) * 100).toFixed(2))]));

  const trendTransitionCount = transitions.length;
  return {
    totalSnapshots: n,
    trendTransitionCount,
    trendTransitionsPer100Bars: Number(((trendTransitionCount / n) * 100).toFixed(2)),
    avgTrendDurationBars: Number((n / Math.max(1, trendRuns.length)).toFixed(2)),
    falseTrendTransitions,
    falseTrendTransitionRatePct:
      trendTransitionCount > 0 ? Number(((falseTrendTransitions / trendTransitionCount) * 100).toFixed(2)) : 0,
    timeSpentPctByTrend: toPct(trendCounts),
    timeSpentPctByVolatility: toPct(volCounts),
    timeSpentPctByStructure: toPct(structCounts),
    transitions
  };
}
