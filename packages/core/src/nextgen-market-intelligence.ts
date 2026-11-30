import { assessMarketDataIntegrity, type MarketTimeframe } from "./data-integrity.js";
import { donchianSanitizeOrEmpty } from "./nextgen-helpers.js";
import type { DonchianBarInput } from "./donchian-swing.js";
import { analyzeCausalMarketStructure, evaluateMtfAlignment } from "./mtf-structure.js";
import { classifyMarketRegimes } from "./regime-intelligence.js";

export type NextGenMarketConditionSnapshot = {
  symbol: string;
  timeframe: MarketTimeframe;
  evaluatedAt: string;
  sourceTimestamp: string | null;
  version: "ng-market-intel-v1";
  dataIntegrityScore: number;
  dataBlocked: boolean;
  regime: string;
  regimeConfidence: number | null;
  regimeDurationBars: number;
  trendDirection: "BULLISH" | "BEARISH" | "NEUTRAL";
  trendStrengthAdx: number | null;
  trendAccelerating: boolean | null;
  volatilityState: "COMPRESSION" | "NORMAL" | "EXPANSION" | "SHOCK";
  volatilityPercentile: number | null;
  momentumState: "BULLISH" | "BEARISH" | "EXHAUSTED_HIGH" | "EXHAUSTED_LOW" | "NEUTRAL";
  structureState: string;
  relativeVolume: number | null;
  volumePriceDisagreement: boolean;
  higherTimeframeAgreement: number | null;
  timeframeDisagreement: string[];
  changePointWarning: boolean;
  warnings: string[];
};

/**
 * Causal variance-ratio change-point detector using ONLY bars <= T (zero lookahead).
 */
export function detectCausalChangePoint(closes: readonly number[], window = 20): boolean {
  if (closes.length < window * 2 + 2) return false;
  const recent = closes.slice(-window);
  const prior = closes.slice(-window * 2, -window);
  const logVar = (xs: readonly number[]) => {
    const rets: number[] = [];
    for (let i = 1; i < xs.length; i++) {
      if (xs[i - 1]! > 0 && xs[i]! > 0) rets.push(Math.log(xs[i]! / xs[i - 1]!));
    }
    if (rets.length < 2) return 0;
    const m = rets.reduce((a, b) => a + b, 0) / rets.length;
    return rets.reduce((s, r) => s + (r - m) ** 2, 0) / (rets.length - 1);
  };
  const vPrior = logVar(prior);
  const vRecent = logVar(recent);
  if (vPrior <= 0) return false;
  const ratio = vRecent / vPrior;
  return ratio >= 2.5 || ratio <= 0.35;
}

export function buildNextGenMarketConditionSnapshot(input: {
  symbol: string;
  timeframe: MarketTimeframe;
  candles: readonly DonchianBarInput[];
  nowMs: number;
  biasesByTimeframe?: Partial<Record<MarketTimeframe, 1 | -1 | 0>>;
}): NextGenMarketConditionSnapshot {
  const periodMs = input.timeframe === "15m" ? 900_000 : input.timeframe === "1h" ? 3_600_000 : input.timeframe === "4h" ? 14_400_000 : 86_400_000;
  // Strictly causal boundary: exclude any candle not yet closed at input.nowMs before integrity & feature computation
  const closedOnly = input.candles.filter((c) => {
    return c.complete !== false && (c.closeTime ?? c.openTime + periodMs - 1) <= input.nowMs;
  });

  const integrity = assessMarketDataIntegrity({
    symbol: input.symbol,
    timeframe: input.timeframe,
    candles: closedOnly,
    nowMs: input.nowMs
  });
  const bars = donchianSanitizeOrEmpty(input.symbol, closedOnly);

  if (integrity.blockSignalGeneration || bars.length < 60) {
    return {
      symbol: input.symbol,
      timeframe: input.timeframe,
      evaluatedAt: new Date(input.nowMs).toISOString(),
      sourceTimestamp: integrity.latestCloseTime ? new Date(integrity.latestCloseTime).toISOString() : null,
      version: "ng-market-intel-v1",
      dataIntegrityScore: integrity.qualityScore,
      dataBlocked: true,
      regime: "UNCLASSIFIED",
      regimeConfidence: null,
      regimeDurationBars: 0,
      trendDirection: "NEUTRAL",
      trendStrengthAdx: null,
      trendAccelerating: null,
      volatilityState: "NORMAL",
      volatilityPercentile: null,
      momentumState: "NEUTRAL",
      structureState: "INSUFFICIENT_DATA",
      relativeVolume: null,
      volumePriceDisagreement: false,
      higherTimeframeAgreement: null,
      timeframeDisagreement: [],
      changePointWarning: false,
      warnings: integrity.blockingReasons
    };
  }

  const regimes = classifyMarketRegimes({ symbol: input.symbol, timeframe: input.timeframe, bars });
  const latestReg = regimes.points[regimes.points.length - 1]!;
  let durationBars = 0;
  for (let idx = regimes.points.length - 1; idx >= 0; idx--) {
    if (regimes.points[idx]!.stableRegime === regimes.latestRegime) durationBars += 1;
    else break;
  }

  const struct = analyzeCausalMarketStructure(bars, 3, 3);
  const closes = bars.map((b) => b.close);
  const changePointWarning = detectCausalChangePoint(closes, 20);

  // Rolling volatility percentile
  const atrPcts = regimes.points.map((p) => p.features.atrPct);
  const currAtrPct = latestReg.features.atrPct;
  const volRank = atrPcts.filter((x) => x <= currAtrPct).length / Math.max(1, atrPcts.length);
  const volState: NextGenMarketConditionSnapshot["volatilityState"] =
    latestReg.features.relativeAtr >= 1.8
      ? "SHOCK"
      : latestReg.features.relativeAtr >= 1.3
        ? "EXPANSION"
        : latestReg.features.relativeAtr <= 0.75
          ? "COMPRESSION"
          : "NORMAL";

  const latestBar = bars[bars.length - 1]!;
  const prevBar = bars[bars.length - 2]!;
  const vols = bars.slice(-20).map((b) => b.volume);
  const avgVol = vols.reduce((a, b) => a + b, 0) / Math.max(1, vols.length);
  const relVol = avgVol > 0 ? Number((latestBar.volume / avgVol).toFixed(4)) : null;
  const priceUp = latestBar.close > prevBar.close;
  const volumePriceDisagreement = relVol !== null && Math.abs(latestBar.close - prevBar.close) / prevBar.close > 0.01 && relVol < 0.7;

  const roc10 = latestReg.features.momentumRoc10Pct;
  const momentumState: NextGenMarketConditionSnapshot["momentumState"] =
    roc10 > 12 ? "EXHAUSTED_HIGH" : roc10 < -12 ? "EXHAUSTED_LOW" : roc10 > 1 ? "BULLISH" : roc10 < -1 ? "BEARISH" : "NEUTRAL";

  const trendDirection: NextGenMarketConditionSnapshot["trendDirection"] =
    latestReg.features.emaSeparationPct > 0.15 ? "BULLISH" : latestReg.features.emaSeparationPct < -0.15 ? "BEARISH" : "NEUTRAL";

  const biases: Partial<Record<MarketTimeframe, 1 | -1 | 0>> = {
    ...(input.biasesByTimeframe ?? {}),
    [input.timeframe]: trendDirection === "BULLISH" ? 1 : trendDirection === "BEARISH" ? -1 : 0
  };
  const mtf = evaluateMtfAlignment({ primaryTimeframe: input.timeframe, biasesByTimeframe: biases });
  const htfVals = Object.values(mtf.higherTimeframes);
  const agreeCount = htfVals.filter((v) => v !== 0 && v === mtf.primaryBias).length;
  const htfAgreement = htfVals.length > 0 ? Number((agreeCount / htfVals.length).toFixed(2)) : null;

  const warnings: string[] = [];
  if (changePointWarning) warnings.push("CAUSAL_CHANGE_POINT_DETECTED");
  if (volumePriceDisagreement) warnings.push("VOLUME_PRICE_DISAGREEMENT");
  if (mtf.disagreements.length > 0) warnings.push(`MTF_DISAGREEMENT:${mtf.disagreements.join(",")}`);
  if (priceUp && momentumState === "EXHAUSTED_HIGH") warnings.push("MOMENTUM_OVEREXTENSION");

  return {
    symbol: input.symbol,
    timeframe: input.timeframe,
    evaluatedAt: new Date(input.nowMs).toISOString(),
    sourceTimestamp: integrity.latestCloseTime ? new Date(integrity.latestCloseTime).toISOString() : null,
    version: "ng-market-intel-v1",
    dataIntegrityScore: integrity.qualityScore,
    dataBlocked: false,
    regime: regimes.latestRegime,
    regimeConfidence: latestReg.confidence,
    regimeDurationBars: durationBars,
    trendDirection,
    trendStrengthAdx: Number(latestReg.features.adx14.toFixed(2)),
    trendAccelerating: Math.abs(latestReg.features.emaFastSlopePct) > 0.25,
    volatilityState: volState,
    volatilityPercentile: Number((volRank * 100).toFixed(1)),
    momentumState,
    structureState: struct.latestEvent?.type ?? (struct.trendBias === 1 ? "BULLISH_STRUCTURE" : struct.trendBias === -1 ? "BEARISH_STRUCTURE" : "NEUTRAL"),
    relativeVolume: relVol,
    volumePriceDisagreement,
    higherTimeframeAgreement: htfAgreement,
    timeframeDisagreement: mtf.disagreements,
    changePointWarning,
    warnings
  };
}
