import type { Candle, Direction } from "./index.js";
import { ema, rewardRisk, validateSignalLevels } from "./index.js";
import { analyzeMarketStructure, atr, rsi } from "./indicators.js";
import { analyzeLiquidity } from "./market-structure.js";
import { analyzeMultiTimeframe } from "./multi-timeframe.js";
import { deterministicHexHash } from "./news-intelligence.js";
import { detectMarketRegimeV2, type MarketRegimeSnapshotV2 } from "./regime-engine-v2.js";

export type HtfHypothesisId =
  | "HTF-A1-TREND-PULLBACK-LONG"
  | "HTF-A2-TREND-PULLBACK-SHORT"
  | "HTF-A3-DEEP-STRUCTURAL-RECLAIM"
  | "HTF-B1-RANGE-BREAKOUT-RETEST"
  | "HTF-B2-DIRECT-COMPRESSION-BO"
  | "HTF-B3-1D-ALIGNED-BO-RETEST"
  | "HTF-C1-TREND-ALIGNED-SR-REV"
  | "HTF-C2-COUNTERTREND-SR-EXTREME"
  | "HTF-C3-DAILY-LEVEL-REJECTION"
  | "HTF-D1-SWEEP-RECLAIM-DISPLACE"
  | "HTF-D2-MAJOR-POOL-SWEEP-1D"
  | "HTF-D3-SWEEP-EXHAUSTION-CONTRA";

export type HtfHypothesisSpec = {
  hypothesisId: HtfHypothesisId;
  family: "A_TREND_CONTINUATION" | "B_BREAKOUT_RETEST" | "C_SR_REVERSAL" | "D_LIQUIDITY_DISPLACEMENT";
  version: string;
  timeframe: "4h";
  contextTimeframe: "1d";
  allowedDirections: Direction[];
  rrTarget: number;
  maxHoldHours: number;
  defaultCostModel: string;
  economicRationale: string;
};

export const HTF_HYPOTHESIS_SPECS: Record<HtfHypothesisId, HtfHypothesisSpec> = {
  "HTF-A1-TREND-PULLBACK-LONG": {
    hypothesisId: "HTF-A1-TREND-PULLBACK-LONG",
    family: "A_TREND_CONTINUATION",
    version: "1.0.0",
    timeframe: "4h",
    contextTimeframe: "1d",
    allowedDirections: ["LONG"],
    rrTarget: 2.0,
    maxHoldHours: 120,
    defaultCostModel: "cost-v2-20bps",
    economicRationale: "4h pullbacks inside established 1d+4h uptrends capture larger trend swings with 1.5*ATR_4h stops to keep cost drag < 0.08R."
  },
  "HTF-A2-TREND-PULLBACK-SHORT": {
    hypothesisId: "HTF-A2-TREND-PULLBACK-SHORT",
    family: "A_TREND_CONTINUATION",
    version: "1.0.0",
    timeframe: "4h",
    contextTimeframe: "1d",
    allowedDirections: ["SHORT"],
    rrTarget: 2.0,
    maxHoldHours: 120,
    defaultCostModel: "cost-v2-20bps",
    economicRationale: "4h rallies inside established 1d+4h downtrends test directional asymmetry on crypto perpetuals."
  },
  "HTF-A3-DEEP-STRUCTURAL-RECLAIM": {
    hypothesisId: "HTF-A3-DEEP-STRUCTURAL-RECLAIM",
    family: "A_TREND_CONTINUATION",
    version: "1.0.0",
    timeframe: "4h",
    contextTimeframe: "1d",
    allowedDirections: ["LONG", "SHORT"],
    rrTarget: 2.2,
    maxHoldHours: 144,
    defaultCostModel: "cost-v2-20bps",
    economicRationale: "Deeper pullbacks touching 4h EMA20 with 1.8*ATR_4h structural stops reduce premature stop-outs."
  },
  "HTF-B1-RANGE-BREAKOUT-RETEST": {
    hypothesisId: "HTF-B1-RANGE-BREAKOUT-RETEST",
    family: "B_BREAKOUT_RETEST",
    version: "1.0.0",
    timeframe: "4h",
    contextTimeframe: "1d",
    allowedDirections: ["LONG", "SHORT"],
    rrTarget: 2.0,
    maxHoldHours: 144,
    defaultCostModel: "cost-v2-20bps",
    economicRationale: "Multi-day 4h range breakouts with volume and retest hold avoid intrabar false breaks."
  },
  "HTF-B2-DIRECT-COMPRESSION-BO": {
    hypothesisId: "HTF-B2-DIRECT-COMPRESSION-BO",
    family: "B_BREAKOUT_RETEST",
    version: "1.0.0",
    timeframe: "4h",
    contextTimeframe: "1d",
    allowedDirections: ["LONG", "SHORT"],
    rrTarget: 2.0,
    maxHoldHours: 120,
    defaultCostModel: "cost-v2-20bps",
    economicRationale: "Tight 4h compression (<=4.5*ATR) breaking with >=1.4x volume and strong body enters institutional expansion."
  },
  "HTF-B3-1D-ALIGNED-BO-RETEST": {
    hypothesisId: "HTF-B3-1D-ALIGNED-BO-RETEST",
    family: "B_BREAKOUT_RETEST",
    version: "1.0.0",
    timeframe: "4h",
    contextTimeframe: "1d",
    allowedDirections: ["LONG", "SHORT"],
    rrTarget: 2.0,
    maxHoldHours: 144,
    defaultCostModel: "cost-v2-20bps",
    economicRationale: "Requires strict 1d EMA20/EMA50 trend alignment on 4h breakout-retests to filter counter-macro traps."
  },
  "HTF-C1-TREND-ALIGNED-SR-REV": {
    hypothesisId: "HTF-C1-TREND-ALIGNED-SR-REV",
    family: "C_SR_REVERSAL",
    version: "1.0.0",
    timeframe: "4h",
    contextTimeframe: "1d",
    allowedDirections: ["LONG", "SHORT"],
    rrTarget: 2.0,
    maxHoldHours: 120,
    defaultCostModel: "cost-v2-20bps",
    economicRationale: "Multi-touch 4h S/R rejections aligned with 1d trend capture pullback terminations at structural levels."
  },
  "HTF-C2-COUNTERTREND-SR-EXTREME": {
    hypothesisId: "HTF-C2-COUNTERTREND-SR-EXTREME",
    family: "C_SR_REVERSAL",
    version: "1.0.0",
    timeframe: "4h",
    contextTimeframe: "1d",
    allowedDirections: ["LONG", "SHORT"],
    rrTarget: 2.0,
    maxHoldHours: 96,
    defaultCostModel: "cost-v2-20bps",
    economicRationale: "Tests whether extreme 4h RSI (<=35 or >=65) at multi-touch S/R produces viable mean-reversion."
  },
  "HTF-C3-DAILY-LEVEL-REJECTION": {
    hypothesisId: "HTF-C3-DAILY-LEVEL-REJECTION",
    family: "C_SR_REVERSAL",
    version: "1.0.0",
    timeframe: "4h",
    contextTimeframe: "1d",
    allowedDirections: ["LONG", "SHORT"],
    rrTarget: 2.0,
    maxHoldHours: 120,
    defaultCostModel: "cost-v2-20bps",
    economicRationale: "Rejections off established 1d swing highs/lows carry higher structural significance than 1h pivots."
  },
  "HTF-D1-SWEEP-RECLAIM-DISPLACE": {
    hypothesisId: "HTF-D1-SWEEP-RECLAIM-DISPLACE",
    family: "D_LIQUIDITY_DISPLACEMENT",
    version: "1.0.0",
    timeframe: "4h",
    contextTimeframe: "1d",
    allowedDirections: ["LONG", "SHORT"],
    rrTarget: 2.0,
    maxHoldHours: 120,
    defaultCostModel: "cost-v2-20bps",
    economicRationale: "4h liquidity sweep + reclaim + body displacement captures stop-run reversals with wider ATR stops."
  },
  "HTF-D2-MAJOR-POOL-SWEEP-1D": {
    hypothesisId: "HTF-D2-MAJOR-POOL-SWEEP-1D",
    family: "D_LIQUIDITY_DISPLACEMENT",
    version: "1.0.0",
    timeframe: "4h",
    contextTimeframe: "1d",
    allowedDirections: ["LONG", "SHORT"],
    rrTarget: 2.0,
    maxHoldHours: 120,
    defaultCostModel: "cost-v2-20bps",
    economicRationale: "Restricts 4h sweeps to EQH/EQL/PDH/PDL pools with 1d non-opposing bias."
  },
  "HTF-D3-SWEEP-EXHAUSTION-CONTRA": {
    hypothesisId: "HTF-D3-SWEEP-EXHAUSTION-CONTRA",
    family: "D_LIQUIDITY_DISPLACEMENT",
    version: "1.0.0",
    timeframe: "4h",
    contextTimeframe: "1d",
    allowedDirections: ["LONG", "SHORT"],
    rrTarget: 2.0,
    maxHoldHours: 120,
    defaultCostModel: "cost-v2-20bps",
    economicRationale: "Volume-backed (>=1.4x) 4h liquidity sweeps identify capitulation exhaustion."
  }
};

export type HtfSignal = {
  signalKey: string;
  eventKey: string;
  hypothesisId: HtfHypothesisId;
  symbol: string;
  timeframe: "4h";
  direction: Direction;
  evaluationTimestamp: number;
  entryPrice: number;
  stopLossPrice: number;
  targets: number[];
  entryAtrPct: number;
  regime: MarketRegimeSnapshotV2;
  dailyBias: "BULLISH" | "BEARISH" | "NEUTRAL";
  conditionsSatisfied: string[];
};

const HOUR_MS = 3_600_000;
export const FOUR_HOUR_MS = 4 * HOUR_MS;
export const ONE_DAY_MS = 24 * HOUR_MS;

/**
 * Strictly causal candle aggregator: only includes finalized 1h bars with closeTime <= asOfCloseTime
 * and only emits buckets whose full duration has closed (bucketClose <= asOfCloseTime).
 */
export function buildCausalTimeframeCandles(
  candles1h: Candle[],
  asOfCloseTime: number,
  bucketMs: number,
  requiredBarsPerBucket: number
): Candle[] {
  const closed = candles1h.filter((c) => c.complete && c.closeTime <= asOfCloseTime);
  const buckets = new Map<number, Candle[]>();
  for (const c of closed) {
    const bucketOpen = Math.floor(c.openTime / bucketMs) * bucketMs;
    let arr = buckets.get(bucketOpen);
    if (!arr) {
      arr = [];
      buckets.set(bucketOpen, arr);
    }
    arr.push(c);
  }
  const out: Candle[] = [];
  for (const [bucketOpen, arr] of [...buckets.entries()].sort((a, b) => a[0] - b[0])) {
    const bucketClose = bucketOpen + bucketMs - 1;
    if (bucketClose > asOfCloseTime || arr.length < requiredBarsPerBucket) continue;
    arr.sort((a, b) => a.openTime - b.openTime);
    out.push({
      openTime: bucketOpen,
      closeTime: bucketClose,
      open: arr[0]!.open,
      high: Math.max(...arr.map((x) => x.high)),
      low: Math.min(...arr.map((x) => x.low)),
      close: arr[arr.length - 1]!.close,
      volume: arr.reduce((s, x) => s + (x.volume ?? 0), 0),
      complete: true
    });
  }
  return out;
}

function getDailyBias(candles1d: Candle[]): "BULLISH" | "BEARISH" | "NEUTRAL" {
  if (candles1d.length < 30) return "NEUTRAL";
  const closes = candles1d.map((c) => c.close);
  const e10 = ema(closes, 10).at(-1) ?? 0;
  const e25 = ema(closes, 25).at(-1) ?? 0;
  const cur = closes.at(-1) ?? 0;
  if (e10 > e25 && cur > e25) return "BULLISH";
  if (e10 < e25 && cur < e25) return "BEARISH";
  return "NEUTRAL";
}

function makeHtfSignal(input: {
  hypothesisId: HtfHypothesisId;
  symbol: string;
  curr4h: Candle;
  direction: Direction;
  entryPrice: number;
  stopLossPrice: number;
  rrTarget: number;
  atr4h: number;
  regime: MarketRegimeSnapshotV2;
  dailyBias: "BULLISH" | "BEARISH" | "NEUTRAL";
  conditionsSatisfied: string[];
}): HtfSignal | null {
  const risk = Math.abs(input.entryPrice - input.stopLossPrice);
  if (!Number.isFinite(risk) || risk <= 0) return null;
  const target = input.direction === "LONG" ? input.entryPrice + input.rrTarget * risk : input.entryPrice - input.rrTarget * risk;
  const check = validateSignalLevels(input.direction, input.entryPrice, input.stopLossPrice, [target], 1.8);
  if (!check.valid) return null;

  return {
    signalKey: `htf_sig_${deterministicHexHash(`${input.hypothesisId}|${input.symbol}|${input.curr4h.closeTime}`).slice(0, 24)}`,
    eventKey: `htf_evt_${deterministicHexHash(`${input.hypothesisId}|${input.symbol}|${input.direction}|${input.curr4h.closeTime}`).slice(0, 20)}`,
    hypothesisId: input.hypothesisId,
    symbol: input.symbol,
    timeframe: "4h",
    direction: input.direction,
    evaluationTimestamp: input.curr4h.closeTime,
    entryPrice: Number(input.entryPrice.toFixed(8)),
    stopLossPrice: Number(input.stopLossPrice.toFixed(8)),
    targets: [Number(target.toFixed(8))],
    entryAtrPct: Number(((input.atr4h / input.entryPrice) * 100).toFixed(4)),
    regime: input.regime,
    dailyBias: input.dailyBias,
    conditionsSatisfied: input.conditionsSatisfied
  };
}

export type HtfIntelligenceFilterOptions = {
  enableStructureFilter?: boolean;
  enableMtfFilter?: boolean;
  enableCrossMarketFilter?: boolean;
  minStopDistancePct?: number;
  candles1h?: Candle[];
  btcCandles4h?: Candle[];
};

export function evaluateHtfHypothesesAt4hBar(input: {
  symbol: string;
  candles4h: Candle[];
  candles1d: Candle[];
  intelligenceOptions?: HtfIntelligenceFilterOptions;
}): HtfSignal[] {
  const c4h = input.candles4h.filter((c) => c.complete);
  if (c4h.length < 80) return [];
  const curr = c4h[c4h.length - 1]!;
  const c1d = input.candles1d.filter((c) => c.complete && c.closeTime <= curr.closeTime);
  if (c1d.length < 30) return [];

  const atrSeries = atr(c4h, 14);
  const atrCurr = atrSeries.at(-1) ?? 0;
  if (!Number.isFinite(atrCurr) || atrCurr <= 0) return [];

  const closes = c4h.map((c) => c.close);
  const e20 = ema(closes, 20).at(-1) ?? 0;
  const e50 = ema(closes, 50).at(-1) ?? 0;
  const rsiCurr = rsi(closes, 14).at(-1) ?? 50;
  const dailyBias = getDailyBias(c1d);
  const regime = detectMarketRegimeV2({
    instrument: input.symbol,
    timeframe: "4h",
    candles: c4h.slice(-120),
    evaluationTimestamp: curr.closeTime
  });

  const signals: HtfSignal[] = [];
  const push = (s: HtfSignal | null) => {
    if (s) signals.push(s);
  };

  // Family A: Trend Continuation
  const recent3 = c4h.slice(-4, -1);
  const minLow3 = Math.min(...recent3.map((b) => b.low));
  const maxHigh3 = Math.max(...recent3.map((b) => b.high));
  const swingLow4 = Math.min(...c4h.slice(-4).map((b) => b.low));
  const swingHigh4 = Math.max(...c4h.slice(-4).map((b) => b.high));

  if (dailyBias === "BULLISH" && e20 > e50 && curr.close > e20 && curr.close > curr.open) {
    if (minLow3 <= e20 + 0.5 * atrCurr && minLow3 >= e50 - 0.5 * atrCurr && rsiCurr >= 42 && rsiCurr <= 68) {
      push(makeHtfSignal({
        hypothesisId: "HTF-A1-TREND-PULLBACK-LONG",
        symbol: input.symbol,
        curr4h: curr,
        direction: "LONG",
        entryPrice: curr.close,
        stopLossPrice: Math.min(swingLow4 - 0.4 * atrCurr, curr.close - 1.5 * atrCurr),
        rrTarget: 2.0,
        atr4h: atrCurr,
        regime,
        dailyBias,
        conditionsSatisfied: ["1D_BULLISH", "4H_EMA20_ABOVE_EMA50", "4H_PULLBACK_RECLAIM"]
      }));
    }
    if (minLow3 <= e20) {
      push(makeHtfSignal({
        hypothesisId: "HTF-A3-DEEP-STRUCTURAL-RECLAIM",
        symbol: input.symbol,
        curr4h: curr,
        direction: "LONG",
        entryPrice: curr.close,
        stopLossPrice: Math.min(swingLow4 - 0.5 * atrCurr, curr.close - 1.8 * atrCurr),
        rrTarget: 2.2,
        atr4h: atrCurr,
        regime,
        dailyBias,
        conditionsSatisfied: ["1D_BULLISH", "4H_DEEP_EMA20_RECLAIM"]
      }));
    }
  }
  if (dailyBias === "BEARISH" && e20 < e50 && curr.close < e20 && curr.close < curr.open) {
    if (maxHigh3 >= e20 - 0.5 * atrCurr && maxHigh3 <= e50 + 0.5 * atrCurr && rsiCurr >= 32 && rsiCurr <= 58) {
      push(makeHtfSignal({
        hypothesisId: "HTF-A2-TREND-PULLBACK-SHORT",
        symbol: input.symbol,
        curr4h: curr,
        direction: "SHORT",
        entryPrice: curr.close,
        stopLossPrice: Math.max(swingHigh4 + 0.4 * atrCurr, curr.close + 1.5 * atrCurr),
        rrTarget: 2.0,
        atr4h: atrCurr,
        regime,
        dailyBias,
        conditionsSatisfied: ["1D_BEARISH", "4H_EMA20_BELOW_EMA50", "4H_PULLBACK_RECLAIM"]
      }));
    }
    if (maxHigh3 >= e20) {
      push(makeHtfSignal({
        hypothesisId: "HTF-A3-DEEP-STRUCTURAL-RECLAIM",
        symbol: input.symbol,
        curr4h: curr,
        direction: "SHORT",
        entryPrice: curr.close,
        stopLossPrice: Math.max(swingHigh4 + 0.5 * atrCurr, curr.close + 1.8 * atrCurr),
        rrTarget: 2.2,
        atr4h: atrCurr,
        regime,
        dailyBias,
        conditionsSatisfied: ["1D_BEARISH", "4H_DEEP_EMA20_RECLAIM"]
      }));
    }
  }

  // Family B: Breakout and Retest
  const rangeBars = c4h.slice(-24, -4);
  const recentBars = c4h.slice(-4, -1);
  const vols = c4h.slice(-21, -1).map((b) => b.volume ?? 0);
  const avgVol = vols.reduce((a, b) => a + b, 0) / Math.max(1, vols.length);
  const boxHigh = Math.max(...rangeBars.map((b) => b.high));
  const boxLow = Math.min(...rangeBars.map((b) => b.low));
  const boxWidth = boxHigh - boxLow;

  if (boxWidth > 0 && boxWidth <= 6.5 * atrCurr) {
    const bullBo = recentBars.some((b) => b.close > boxHigh && (b.volume ?? 0) >= 1.2 * avgVol);
    const bearBo = recentBars.some((b) => b.close < boxLow && (b.volume ?? 0) >= 1.2 * avgVol);

    if (bullBo && dailyBias !== "BEARISH" && curr.low <= boxHigh + 0.6 * atrCurr && curr.close > boxHigh && curr.close > curr.open) {
      push(makeHtfSignal({
        hypothesisId: "HTF-B1-RANGE-BREAKOUT-RETEST",
        symbol: input.symbol,
        curr4h: curr,
        direction: "LONG",
        entryPrice: curr.close,
        stopLossPrice: Math.min(curr.low, boxHigh) - 1.5 * atrCurr,
        rrTarget: 2.0,
        atr4h: atrCurr,
        regime,
        dailyBias,
        conditionsSatisfied: ["4H_RANGE_BO_UP", "VOLUME_1.2X", "RETEST_HOLD"]
      }));
      if (dailyBias === "BULLISH") {
        push(makeHtfSignal({
          hypothesisId: "HTF-B3-1D-ALIGNED-BO-RETEST",
          symbol: input.symbol,
          curr4h: curr,
          direction: "LONG",
          entryPrice: curr.close,
          stopLossPrice: Math.min(curr.low, boxHigh) - 1.8 * atrCurr,
          rrTarget: 2.0,
          atr4h: atrCurr,
          regime,
          dailyBias,
          conditionsSatisfied: ["1D_BULLISH", "4H_RANGE_BO_UP", "RETEST_HOLD"]
        }));
      }
    } else if (bearBo && dailyBias !== "BULLISH" && curr.high >= boxLow - 0.6 * atrCurr && curr.close < boxLow && curr.close < curr.open) {
      push(makeHtfSignal({
        hypothesisId: "HTF-B1-RANGE-BREAKOUT-RETEST",
        symbol: input.symbol,
        curr4h: curr,
        direction: "SHORT",
        entryPrice: curr.close,
        stopLossPrice: Math.max(curr.high, boxLow) + 1.5 * atrCurr,
        rrTarget: 2.0,
        atr4h: atrCurr,
        regime,
        dailyBias,
        conditionsSatisfied: ["4H_RANGE_BO_DOWN", "VOLUME_1.2X", "RETEST_HOLD"]
      }));
      if (dailyBias === "BEARISH") {
        push(makeHtfSignal({
          hypothesisId: "HTF-B3-1D-ALIGNED-BO-RETEST",
          symbol: input.symbol,
          curr4h: curr,
          direction: "SHORT",
          entryPrice: curr.close,
          stopLossPrice: Math.max(curr.high, boxLow) + 1.8 * atrCurr,
          rrTarget: 2.0,
          atr4h: atrCurr,
          regime,
          dailyBias,
          conditionsSatisfied: ["1D_BEARISH", "4H_RANGE_BO_DOWN", "RETEST_HOLD"]
        }));
      }
    }
  }

  const tightBars = c4h.slice(-17, -1);
  const tightHigh = Math.max(...tightBars.map((b) => b.high));
  const tightLow = Math.min(...tightBars.map((b) => b.low));
  const currRange = curr.high - curr.low;
  const currBody = Math.abs(curr.close - curr.open);
  if (tightHigh - tightLow <= 4.5 * atrCurr && currRange >= 1.2 * atrCurr && currBody >= 0.55 * currRange && (curr.volume ?? 0) >= 1.4 * avgVol) {
    if (curr.close > tightHigh && dailyBias !== "BEARISH") {
      push(makeHtfSignal({
        hypothesisId: "HTF-B2-DIRECT-COMPRESSION-BO",
        symbol: input.symbol,
        curr4h: curr,
        direction: "LONG",
        entryPrice: curr.close,
        stopLossPrice: curr.close - 1.6 * atrCurr,
        rrTarget: 2.0,
        atr4h: atrCurr,
        regime,
        dailyBias,
        conditionsSatisfied: ["4H_TIGHT_BOX", "VOL_1.4X_DISPLACEMENT_UP"]
      }));
    } else if (curr.close < tightLow && dailyBias !== "BULLISH") {
      push(makeHtfSignal({
        hypothesisId: "HTF-B2-DIRECT-COMPRESSION-BO",
        symbol: input.symbol,
        curr4h: curr,
        direction: "SHORT",
        entryPrice: curr.close,
        stopLossPrice: curr.close + 1.6 * atrCurr,
        rrTarget: 2.0,
        atr4h: atrCurr,
        regime,
        dailyBias,
        conditionsSatisfied: ["4H_TIGHT_BOX", "VOL_1.4X_DISPLACEMENT_DOWN"]
      }));
    }
  }

  // Family C: Structural Support and Resistance Reversal
  const hist4h = c4h.slice(-70, -1);
  const tol = 0.5 * atrCurr;
  const sLows: number[] = [];
  const sHighs: number[] = [];
  for (let i = 2; i < hist4h.length - 2; i++) {
    const b = hist4h[i]!;
    if (b.low <= hist4h[i - 1]!.low && b.low <= hist4h[i - 2]!.low && b.low <= hist4h[i + 1]!.low && b.low <= hist4h[i + 2]!.low) sLows.push(b.low);
    if (b.high >= hist4h[i - 1]!.high && b.high >= hist4h[i - 2]!.high && b.high >= hist4h[i + 1]!.high && b.high >= hist4h[i + 2]!.high) sHighs.push(b.high);
  }
  const supHit = sLows.find((lvl) => sLows.filter((x) => Math.abs(x - lvl) <= tol).length >= 2 && curr.low <= lvl + 0.3 * atrCurr && curr.close > lvl);
  const resHit = sHighs.find((lvl) => sHighs.filter((x) => Math.abs(x - lvl) <= tol).length >= 2 && curr.high >= lvl - 0.3 * atrCurr && curr.close < lvl);
  const lowerWick = Math.min(curr.open, curr.close) - curr.low;
  const upperWick = curr.high - Math.max(curr.open, curr.close);

  if (supHit !== undefined && currRange > 0 && lowerWick >= 0.4 * currRange && curr.close > curr.open) {
    if (dailyBias === "BULLISH") {
      push(makeHtfSignal({
        hypothesisId: "HTF-C1-TREND-ALIGNED-SR-REV",
        symbol: input.symbol,
        curr4h: curr,
        direction: "LONG",
        entryPrice: curr.close,
        stopLossPrice: Math.min(curr.low - 0.5 * atrCurr, curr.close - 1.5 * atrCurr),
        rrTarget: 2.0,
        atr4h: atrCurr,
        regime,
        dailyBias,
        conditionsSatisfied: ["1D_BULLISH", "4H_MULTI_TOUCH_SUPPORT", "WICK_REJECTION"]
      }));
    }
    if (rsiCurr <= 35) {
      push(makeHtfSignal({
        hypothesisId: "HTF-C2-COUNTERTREND-SR-EXTREME",
        symbol: input.symbol,
        curr4h: curr,
        direction: "LONG",
        entryPrice: curr.close,
        stopLossPrice: Math.min(curr.low - 0.5 * atrCurr, curr.close - 1.5 * atrCurr),
        rrTarget: 2.0,
        atr4h: atrCurr,
        regime,
        dailyBias,
        conditionsSatisfied: ["4H_MULTI_TOUCH_SUPPORT", "RSI_OVERSOLD_35"]
      }));
    }
  }
  if (resHit !== undefined && currRange > 0 && upperWick >= 0.4 * currRange && curr.close < curr.open) {
    if (dailyBias === "BEARISH") {
      push(makeHtfSignal({
        hypothesisId: "HTF-C1-TREND-ALIGNED-SR-REV",
        symbol: input.symbol,
        curr4h: curr,
        direction: "SHORT",
        entryPrice: curr.close,
        stopLossPrice: Math.max(curr.high + 0.5 * atrCurr, curr.close + 1.5 * atrCurr),
        rrTarget: 2.0,
        atr4h: atrCurr,
        regime,
        dailyBias,
        conditionsSatisfied: ["1D_BEARISH", "4H_MULTI_TOUCH_RESISTANCE", "WICK_REJECTION"]
      }));
    }
    if (rsiCurr >= 65) {
      push(makeHtfSignal({
        hypothesisId: "HTF-C2-COUNTERTREND-SR-EXTREME",
        symbol: input.symbol,
        curr4h: curr,
        direction: "SHORT",
        entryPrice: curr.close,
        stopLossPrice: Math.max(curr.high + 0.5 * atrCurr, curr.close + 1.5 * atrCurr),
        rrTarget: 2.0,
        atr4h: atrCurr,
        regime,
        dailyBias,
        conditionsSatisfied: ["4H_MULTI_TOUCH_RESISTANCE", "RSI_OVERBOUGHT_65"]
      }));
    }
  }

  // C3: Daily swing level rejection
  const hist1d = c1d.slice(-25, -1);
  const dLow = Math.min(...hist1d.map((b) => b.low));
  const dHigh = Math.max(...hist1d.map((b) => b.high));
  if (currRange > 0 && curr.low <= dLow + 0.3 * atrCurr && curr.close > dLow && curr.close > curr.open && (lowerWick >= 0.4 * currRange || currBody >= 0.45 * currRange)) {
    push(makeHtfSignal({
      hypothesisId: "HTF-C3-DAILY-LEVEL-REJECTION",
      symbol: input.symbol,
      curr4h: curr,
      direction: "LONG",
      entryPrice: curr.close,
      stopLossPrice: Math.min(curr.low - 0.5 * atrCurr, curr.close - 1.6 * atrCurr),
      rrTarget: 2.0,
      atr4h: atrCurr,
      regime,
      dailyBias,
      conditionsSatisfied: ["1D_SWING_LOW_TEST", "4H_REJECTION_CLOSE"]
    }));
  } else if (currRange > 0 && curr.high >= dHigh - 0.3 * atrCurr && curr.close < dHigh && curr.close < curr.open && (upperWick >= 0.4 * currRange || currBody >= 0.45 * currRange)) {
    push(makeHtfSignal({
      hypothesisId: "HTF-C3-DAILY-LEVEL-REJECTION",
      symbol: input.symbol,
      curr4h: curr,
      direction: "SHORT",
      entryPrice: curr.close,
      stopLossPrice: Math.max(curr.high + 0.5 * atrCurr, curr.close + 1.6 * atrCurr),
      rrTarget: 2.0,
      atr4h: atrCurr,
      regime,
      dailyBias,
      conditionsSatisfied: ["1D_SWING_HIGH_TEST", "4H_REJECTION_CLOSE"]
    }));
  }

  // Family D: Liquidity and Displacement
  const slice80 = c4h.slice(-80);
  const liq = analyzeLiquidity(slice80, 2, 2, 0.002, 30);
  const sweep = liq.sweeps.find((s) => s.sweepIndex === slice80.length - 1 && s.outcome === "REJECTION");
  if (sweep && currRange >= atrCurr && currBody >= 0.4 * currRange) {
    const isBull = sweep.side === "sellside" && curr.close > curr.open && lowerWick >= 0.35 * currRange;
    const isBear = sweep.side === "buyside" && curr.close < curr.open && upperWick >= 0.35 * currRange;
    const dir: Direction | null = isBull ? "LONG" : isBear ? "SHORT" : null;
    if (dir) {
      const stop = dir === "LONG"
        ? Math.min(curr.low - 0.5 * atrCurr, curr.close - 1.5 * atrCurr)
        : Math.max(curr.high + 0.5 * atrCurr, curr.close + 1.5 * atrCurr);
      push(makeHtfSignal({
        hypothesisId: "HTF-D1-SWEEP-RECLAIM-DISPLACE",
        symbol: input.symbol,
        curr4h: curr,
        direction: dir,
        entryPrice: curr.close,
        stopLossPrice: stop,
        rrTarget: 2.0,
        atr4h: atrCurr,
        regime,
        dailyBias,
        conditionsSatisfied: [`SWEEP_${sweep.levelType}`, "4H_DISPLACEMENT_BODY"]
      }));
      if (/^(EQH|EQL|PDH|PDL)$/.test(sweep.levelType) && ((dir === "LONG" && dailyBias !== "BEARISH") || (dir === "SHORT" && dailyBias !== "BULLISH"))) {
        push(makeHtfSignal({
          hypothesisId: "HTF-D2-MAJOR-POOL-SWEEP-1D",
          symbol: input.symbol,
          curr4h: curr,
          direction: dir,
          entryPrice: curr.close,
          stopLossPrice: dir === "LONG" ? Math.min(stop, curr.close - 1.6 * atrCurr) : Math.max(stop, curr.close + 1.6 * atrCurr),
          rrTarget: 2.0,
          atr4h: atrCurr,
          regime,
          dailyBias,
          conditionsSatisfied: [`MAJOR_POOL_${sweep.levelType}`, "1D_NON_OPPOSING"]
        }));
      }
      if ((curr.volume ?? 0) >= 1.4 * avgVol) {
        push(makeHtfSignal({
          hypothesisId: "HTF-D3-SWEEP-EXHAUSTION-CONTRA",
          symbol: input.symbol,
          curr4h: curr,
          direction: dir,
          entryPrice: curr.close,
          stopLossPrice: dir === "LONG" ? Math.min(stop, curr.close - 1.6 * atrCurr) : Math.max(stop, curr.close + 1.6 * atrCurr),
          rrTarget: 2.0,
          atr4h: atrCurr,
          regime,
          dailyBias,
          conditionsSatisfied: [`SWEEP_${sweep.levelType}`, "VOLUME_EXHAUSTION_1.4X"]
        }));
      }
    }
  }

  const opts = input.intelligenceOptions;
  if (!opts) return signals;

  const needStruct = Boolean(opts.enableStructureFilter);
  const needMtf = Boolean(opts.enableMtfFilter);
  const needXmk = Boolean(opts.enableCrossMarketFilter);
  const minStopPct = opts.minStopDistancePct ?? 0;
  if (!needStruct && !needMtf && !needXmk && minStopPct <= 0) return signals;

  const struct4h = needStruct ? analyzeMarketStructure(c4h.slice(-120), 2, 2) : null;
  const recentStruct4h = struct4h
    ? struct4h.events.filter((e) => e.index >= Math.max(0, Math.min(120, c4h.length) - 6)).map((e) => e.type)
    : [];

  const mtf = needMtf
    ? analyzeMultiTimeframe({
        symbol: input.symbol,
        snapshotTimestamp: curr.closeTime,
        candlesByTimeframe: {
          "1d": c1d.slice(-60),
          "4h": c4h.slice(-120),
          ...(opts.candles1h ? { "1h": opts.candles1h.filter((c) => c.complete && c.closeTime <= curr.closeTime).slice(-120) } : {})
        }
      })
    : null;
  const regime1d = needMtf
    ? detectMarketRegimeV2({
        instrument: input.symbol,
        timeframe: "1d",
        candles: c1d.slice(-60),
        evaluationTimestamp: curr.closeTime,
        minBars: 30
      })
    : null;
  const btcRegime4h =
    needXmk && opts.btcCandles4h && opts.btcCandles4h.length >= 60
      ? detectMarketRegimeV2({
          instrument: "BTCUSDT",
          timeframe: "4h",
          candles: opts.btcCandles4h.filter((c) => c.complete && c.closeTime <= curr.closeTime).slice(-120),
          evaluationTimestamp: curr.closeTime
        })
      : null;

  return signals.filter((s) => {
    if (minStopPct > 0) {
      const stopDistPct = (Math.abs(s.entryPrice - s.stopLossPrice) / s.entryPrice) * 100;
      if (stopDistPct < minStopPct) return false;
    }
    if (struct4h) {
      if (s.direction === "SHORT" && (struct4h.trend === "up" || recentStruct4h.includes("CHOCH_UP"))) return false;
      if (s.direction === "LONG" && (struct4h.trend === "down" || recentStruct4h.includes("CHOCH_DOWN"))) return false;
    }
    if (mtf && regime1d) {
      const expectedBias = s.direction === "LONG" ? "BULLISH" : "BEARISH";
      if (
        mtf.higherTimeframeBias !== expectedBias ||
        mtf.structuralAlignment === "CONFLICTING_STRUCTURE" ||
        mtf.structuralAlignment === "COUNTERTREND_MOVEMENT" ||
        regime1d.trendState === "RANGING"
      ) {
        return false;
      }
    }
    if (btcRegime4h) {
      if (s.direction === "SHORT" && btcRegime4h.trendState === "STRONG_UPTREND") return false;
      if (s.direction === "LONG" && btcRegime4h.trendState === "STRONG_DOWNTREND") return false;
    }
    return true;
  });
}

export const HTF_A2_BFG_FROZEN_SPEC = {
  hypothesisId: "HTF-A2-TREND-PULLBACK-SHORT" as const,
  strategyVersion: "1.0.0" as const,
  timeframe: "4h" as const,
  contextTimeframe: "1d" as const,
  direction: "SHORT" as const,
  rrTarget: 2.0,
  maxHoldHours: 120,
  enableStructureFilter: true,
  enableMtfFilter: true,
  enableCrossMarketFilter: true,
  minStopDistancePct: 1.5,
  costModel: "cost-v2-20bps" as const,
  outcomeVersion: "outcome-v3" as const,
  baseRiskPerTradePct: 1.0,
  maxConcurrentPositions: 5,
  onePerSymbol: true,
  maxPerCluster: 2,
  clusterRiskBudgetR: 1.5,
  cooldownAfterConsecutiveLosses: 1,
  cooldownDurationHours: 48,
  correlationExposureEnabled: true,
  minCorrThreshold: 0.7,
  volatilitySizingEnabled: true,
  baselineAtrPct: 2.0,
  minVolScale: 0.35,
  maxVolScale: 1.0
} as const;

export const HTF_A2_BFG_CONFIG_HASH = deterministicHexHash(
  JSON.stringify(HTF_A2_BFG_FROZEN_SPEC)
).slice(0, 16);

export function evaluateCanonicalHtfA2Bfg(input: {
  symbol: string;
  candles4h: Candle[];
  candles1d: Candle[];
  candles1h?: Candle[];
  btcCandles4h?: Candle[];
}): HtfSignal[] {
  return evaluateHtfHypothesesAt4hBar({
    symbol: input.symbol,
    candles4h: input.candles4h,
    candles1d: input.candles1d,
    intelligenceOptions: {
      enableStructureFilter: HTF_A2_BFG_FROZEN_SPEC.enableStructureFilter,
      enableMtfFilter: HTF_A2_BFG_FROZEN_SPEC.enableMtfFilter,
      enableCrossMarketFilter: HTF_A2_BFG_FROZEN_SPEC.enableCrossMarketFilter,
      minStopDistancePct: HTF_A2_BFG_FROZEN_SPEC.minStopDistancePct,
      ...(input.candles1h ? { candles1h: input.candles1h } : {}),
      ...(input.btcCandles4h ? { btcCandles4h: input.btcCandles4h } : {})
    }
  }).filter((s) => s.hypothesisId === "HTF-A2-TREND-PULLBACK-SHORT");
}
