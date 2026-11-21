import type { Candle, Direction } from "./index.js";
import { ema, rewardRisk, validateSignalLevels } from "./index.js";
import { atr, bollinger, rsi } from "./indicators.js";
import { analyzeLiquidity } from "./market-structure.js";
import { deterministicHexHash } from "./news-intelligence.js";
import { detectMarketRegimeV2, type MarketRegimeSnapshotV2 } from "./regime-engine-v2.js";

export type AlphaStrategyId =
  | "ALPHA-TREND-PULLBACK-V1"
  | "ALPHA-LIQUIDITY-SWEEP-V1"
  | "ALPHA-BREAKOUT-RETEST-V1"
  | "ALPHA-SR-REJECTION-V1"
  | "ALPHA-VOL-COMPRESSION-V1";

export type AlphaStrategySpec = {
  strategyId: AlphaStrategyId;
  version: string;
  family: string;
  timeframes: {
    context: "4h";
    primary: "1h";
    precisionOptional?: "15m";
  };
  timeframeRationale: string;
  allowedDirections: Direction[];
  rrTarget: number;
  maxHoldBars: number;
  defaultCostModel: string;
  baseRiskPerTradePct: number;
  regimeAssumptions: string;
};

export const ALPHA_STRATEGY_SPECS: Record<AlphaStrategyId, AlphaStrategySpec> = {
  "ALPHA-TREND-PULLBACK-V1": {
    strategyId: "ALPHA-TREND-PULLBACK-V1",
    version: "1.0.0",
    family: "Trend Continuation and Pullback",
    timeframes: { context: "4h", primary: "1h", precisionOptional: "15m" },
    timeframeRationale: "4h establishes directional EMA structure; 1h captures pullbacks and momentum reclaims.",
    allowedDirections: ["LONG", "SHORT"],
    rrTarget: 2.0,
    maxHoldBars: 48,
    defaultCostModel: "cost-v2-20bps",
    baseRiskPerTradePct: 1.0,
    regimeAssumptions: "Trending or transitioning regimes where 4h EMA20/EMA50 align with 1h pullback direction."
  },
  "ALPHA-LIQUIDITY-SWEEP-V1": {
    strategyId: "ALPHA-LIQUIDITY-SWEEP-V1",
    version: "1.0.0",
    family: "Liquidity Sweep and Reversal",
    timeframes: { context: "4h", primary: "1h", precisionOptional: "15m" },
    timeframeRationale: "1h identifies established swing/EQH/EQL sweeps and rejection closes; 4h provides macro trend context.",
    allowedDirections: ["LONG", "SHORT"],
    rrTarget: 2.0,
    maxHoldBars: 36,
    defaultCostModel: "cost-v2-20bps",
    baseRiskPerTradePct: 1.0,
    regimeAssumptions: "Range or overextended swing extremes with clear wick rejection back inside swept liquidity."
  },
  "ALPHA-BREAKOUT-RETEST-V1": {
    strategyId: "ALPHA-BREAKOUT-RETEST-V1",
    version: "1.0.0",
    family: "Breakout and Retest",
    timeframes: { context: "4h", primary: "1h", precisionOptional: "15m" },
    timeframeRationale: "1h detects range compression, volume-confirmed breakout, and completed-candle retest; 4h filters counter-trend traps.",
    allowedDirections: ["LONG", "SHORT"],
    rrTarget: 2.0,
    maxHoldBars: 48,
    defaultCostModel: "cost-v2-20bps",
    baseRiskPerTradePct: 1.0,
    regimeAssumptions: "Consolidation boundaries broken with above-average volume followed by structural acceptance."
  },
  "ALPHA-SR-REJECTION-V1": {
    strategyId: "ALPHA-SR-REJECTION-V1",
    version: "1.0.0",
    family: "Support and Resistance Rejection",
    timeframes: { context: "4h", primary: "1h" },
    timeframeRationale: "1h requires multi-touch structural S/R zones and rejection wicks; 4h prevents fading strong opposing trends.",
    allowedDirections: ["LONG", "SHORT"],
    rrTarget: 2.0,
    maxHoldBars: 36,
    defaultCostModel: "cost-v2-20bps",
    baseRiskPerTradePct: 1.0,
    regimeAssumptions: "Repeatedly tested horizontal zones with wick rejection and non-extreme opposing 4h trend."
  },
  "ALPHA-VOL-COMPRESSION-V1": {
    strategyId: "ALPHA-VOL-COMPRESSION-V1",
    version: "1.0.0",
    family: "Volatility Compression and Expansion",
    timeframes: { context: "4h", primary: "1h", precisionOptional: "15m" },
    timeframeRationale: "1h measures Bollinger/ATR squeeze and directional expansion with volume; 4h confirms directional bias.",
    allowedDirections: ["LONG", "SHORT"],
    rrTarget: 2.0,
    maxHoldBars: 36,
    defaultCostModel: "cost-v2-20bps",
    baseRiskPerTradePct: 1.0,
    regimeAssumptions: "Low-volatility compression transitioning into volume-backed directional displacement."
  }
};

export type AlphaSignal = {
  signalKey: string;
  eventKey: string;
  strategyId: AlphaStrategyId;
  strategyVersion: string;
  symbol: string;
  timeframe: "1h";
  direction: Direction;
  evaluationTimestamp: number;
  candleOpenTimestamp: number;
  candleCloseTimestamp: number;
  entryPrice: number;
  stopLossPrice: number;
  targets: number[];
  rewardRiskRatio: number;
  entryAtrPct: number;
  regime: {
    trendState: MarketRegimeSnapshotV2["trendState"];
    volatilityState: MarketRegimeSnapshotV2["volatilityState"];
    structureState: MarketRegimeSnapshotV2["structureState"];
    participationState: MarketRegimeSnapshotV2["participationState"];
  };
  higherTimeframeContext: {
    timeframe: "4h";
    trendBias: "BULLISH" | "BEARISH" | "NEUTRAL";
    ema20: number;
    ema50: number;
    closedBarsUsed: number;
  };
  conditionsSatisfied: string[];
  invalidations: string[];
  /** Non-probabilistic heuristic evidence score in [0, 100]; NOT a calibrated win probability. */
  evidenceScore: number;
  evidenceMethodology: string;
};

export type StrategyEvalOutcome = {
  strategyId: AlphaStrategyId;
  signal: AlphaSignal | null;
  rejectionReason: string | null;
};

const HOUR_MS = 3_600_000;
const FOUR_HOUR_MS = 4 * HOUR_MS;

/**
 * Strictly causal 4h candle builder: only uses finalized 1h candles with closeTime <= asOfCloseTime
 * and only emits 4h buckets whose 4th hour (bucketEnd) <= asOfCloseTime.
 */
export function buildCausal4hCandles(candles1h: Candle[], asOfCloseTime: number): Candle[] {
  const closed = candles1h.filter((c) => c.complete && c.closeTime <= asOfCloseTime);
  const buckets = new Map<number, Candle[]>();
  for (const c of closed) {
    const bucketOpen = Math.floor(c.openTime / FOUR_HOUR_MS) * FOUR_HOUR_MS;
    let arr = buckets.get(bucketOpen);
    if (!arr) {
      arr = [];
      buckets.set(bucketOpen, arr);
    }
    arr.push(c);
  }
  const out: Candle[] = [];
  for (const [bucketOpen, arr] of [...buckets.entries()].sort((a, b) => a[0] - b[0])) {
    const bucketClose = bucketOpen + FOUR_HOUR_MS - 1;
    if (bucketClose > asOfCloseTime || arr.length < 4) continue;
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

function get4hContext(candles4h: Candle[]): {
  trendBias: "BULLISH" | "BEARISH" | "NEUTRAL";
  ema20: number;
  ema50: number;
  valid: boolean;
} {
  if (candles4h.length < 52) {
    return { trendBias: "NEUTRAL", ema20: 0, ema50: 0, valid: false };
  }
  const closes = candles4h.map((c) => c.close);
  const e20 = ema(closes, 20);
  const e50 = ema(closes, 50);
  const cur20 = e20.at(-1) ?? 0;
  const cur50 = e50.at(-1) ?? 0;
  const curClose = closes.at(-1) ?? 0;
  let trendBias: "BULLISH" | "BEARISH" | "NEUTRAL" = "NEUTRAL";
  if (cur20 > cur50 && curClose > cur50) trendBias = "BULLISH";
  else if (cur20 < cur50 && curClose < cur50) trendBias = "BEARISH";
  return { trendBias, ema20: cur20, ema50: cur50, valid: true };
}

function makeSignal(input: {
  strategyId: AlphaStrategyId;
  symbol: string;
  curr: Candle;
  direction: Direction;
  entryPrice: number;
  stopLossPrice: number;
  rrTarget: number;
  atrCurr: number;
  regime: MarketRegimeSnapshotV2;
  htf: { trendBias: "BULLISH" | "BEARISH" | "NEUTRAL"; ema20: number; ema50: number; closedBarsUsed: number };
  conditionsSatisfied: string[];
  invalidations: string[];
  evidenceScore: number;
  evidenceMethodology: string;
}): AlphaSignal | null {
  const risk = Math.abs(input.entryPrice - input.stopLossPrice);
  if (!Number.isFinite(risk) || risk <= 0) return null;
  const target1 = input.direction === "LONG" ? input.entryPrice + input.rrTarget * risk : input.entryPrice - input.rrTarget * risk;
  const check = validateSignalLevels(input.direction, input.entryPrice, input.stopLossPrice, [target1], 1.8);
  if (!check.valid) return null;

  const eventKey = `evt_${deterministicHexHash(`${input.strategyId}|${input.symbol}|1h|${input.direction}|${input.curr.closeTime}`).slice(0, 20)}`;
  const signalKey = `sig_${deterministicHexHash(`${input.strategyId}|${ALPHA_STRATEGY_SPECS[input.strategyId].version}|${input.symbol}|${input.curr.closeTime}`).slice(0, 24)}`;
  return {
    signalKey,
    eventKey,
    strategyId: input.strategyId,
    strategyVersion: ALPHA_STRATEGY_SPECS[input.strategyId].version,
    symbol: input.symbol,
    timeframe: "1h",
    direction: input.direction,
    evaluationTimestamp: input.curr.closeTime,
    candleOpenTimestamp: input.curr.openTime,
    candleCloseTimestamp: input.curr.closeTime,
    entryPrice: Number(input.entryPrice.toFixed(8)),
    stopLossPrice: Number(input.stopLossPrice.toFixed(8)),
    targets: [Number(target1.toFixed(8))],
    rewardRiskRatio: Number(rewardRisk(input.direction, input.entryPrice, input.stopLossPrice, target1).toFixed(2)),
    entryAtrPct: Number(((input.atrCurr / input.entryPrice) * 100).toFixed(4)),
    regime: {
      trendState: input.regime.trendState,
      volatilityState: input.regime.volatilityState,
      structureState: input.regime.structureState,
      participationState: input.regime.participationState
    },
    higherTimeframeContext: {
      timeframe: "4h",
      trendBias: input.htf.trendBias,
      ema20: Number(input.htf.ema20.toFixed(6)),
      ema50: Number(input.htf.ema50.toFixed(6)),
      closedBarsUsed: input.htf.closedBarsUsed
    },
    conditionsSatisfied: input.conditionsSatisfied,
    invalidations: input.invalidations,
    evidenceScore: Math.max(0, Math.min(100, Math.round(input.evidenceScore))),
    evidenceMethodology: input.evidenceMethodology
  };
}

export function evaluateMultiStrategyAlphaAtBar(input: {
  symbol: string;
  candles1h: Candle[];
  candles4h?: Candle[];
}): StrategyEvalOutcome[] {
  const closed1h = input.candles1h.filter((c) => c.complete);
  if (closed1h.length < 100) {
    return (Object.keys(ALPHA_STRATEGY_SPECS) as AlphaStrategyId[]).map((strategyId) => ({
      strategyId,
      signal: null,
      rejectionReason: "INSUFFICIENT_1H_HISTORY"
    }));
  }

  const curr = closed1h[closed1h.length - 1]!;
  const prev = closed1h[closed1h.length - 2]!;
  const candles4h = input.candles4h
    ? input.candles4h.filter((c) => c.complete && c.closeTime <= curr.closeTime)
    : buildCausal4hCandles(closed1h, curr.closeTime);
  const htfRaw = get4hContext(candles4h);
  if (!htfRaw.valid) {
    return (Object.keys(ALPHA_STRATEGY_SPECS) as AlphaStrategyId[]).map((strategyId) => ({
      strategyId,
      signal: null,
      rejectionReason: "INSUFFICIENT_4H_HISTORY"
    }));
  }
  const htf = { ...htfRaw, closedBarsUsed: candles4h.length };

  const atrSeries = atr(closed1h, 14);
  const atrCurr = atrSeries.at(-1) ?? 0;
  if (!Number.isFinite(atrCurr) || atrCurr <= 0) {
    return (Object.keys(ALPHA_STRATEGY_SPECS) as AlphaStrategyId[]).map((strategyId) => ({
      strategyId,
      signal: null,
      rejectionReason: "ATR_UNAVAILABLE"
    }));
  }

  const closes = closed1h.map((c) => c.close);
  const e20 = ema(closes, 20);
  const e50 = ema(closes, 50);
  const rsiSeries = rsi(closes, 14);
  const regime = detectMarketRegimeV2({
    instrument: input.symbol,
    timeframe: "1h",
    candles: closed1h.slice(-120),
    evaluationTimestamp: curr.closeTime
  });

  const outcomes: StrategyEvalOutcome[] = [];

  // A. Trend Continuation and Pullback
  {
    const id: AlphaStrategyId = "ALPHA-TREND-PULLBACK-V1";
    const c20 = e20.at(-1) ?? 0;
    const c50 = e50.at(-1) ?? 0;
    const cRsi = rsiSeries.at(-1) ?? 50;
    const recent3 = closed1h.slice(-4, -1);
    const minLow3 = Math.min(...recent3.map((b) => b.low));
    const maxHigh3 = Math.max(...recent3.map((b) => b.high));
    const recent6 = closed1h.slice(-6);
    const swingLow6 = Math.min(...recent6.map((b) => b.low));
    const swingHigh6 = Math.max(...recent6.map((b) => b.high));

    let sig: AlphaSignal | null = null;
    let rej: string | null = "NO_TREND_PULLBACK_SETUP";

    if (htf.trendBias === "BULLISH" && c20 > c50 && curr.close > c20 && curr.close > curr.open) {
      const touchedEma20 = minLow3 <= c20 + 0.35 * atrCurr && minLow3 >= c50 - 0.5 * atrCurr;
      const rsiOk = cRsi >= 45 && cRsi <= 68;
      if (touchedEma20 && rsiOk) {
        sig = makeSignal({
          strategyId: id,
          symbol: input.symbol,
          curr,
          direction: "LONG",
          entryPrice: curr.close,
          stopLossPrice: swingLow6 - 0.5 * atrCurr,
          rrTarget: ALPHA_STRATEGY_SPECS[id].rrTarget,
          atrCurr,
          regime,
          htf,
          conditionsSatisfied: ["4H_BULLISH_EMA", "1H_EMA20_ABOVE_EMA50", "1H_PULLBACK_TO_EMA20", "BULLISH_RECLAIM_CLOSE", "RSI_MOMENTUM_WINDOW"],
          invalidations: ["CLOSE_BELOW_EMA50", "SWING_LOW_BREAK"],
          evidenceScore: 60 + Math.min(25, ((curr.close - c20) / atrCurr) * 15),
          evidenceMethodology: "Deterministic confluence count (4h bias + 1h pullback + reclaim + RSI)"
        });
        rej = sig ? null : "INVALID_LEVELS";
      }
    } else if (htf.trendBias === "BEARISH" && c20 < c50 && curr.close < c20 && curr.close < curr.open) {
      const touchedEma20 = maxHigh3 >= c20 - 0.35 * atrCurr && maxHigh3 <= c50 + 0.5 * atrCurr;
      const rsiOk = cRsi >= 32 && cRsi <= 55;
      if (touchedEma20 && rsiOk) {
        sig = makeSignal({
          strategyId: id,
          symbol: input.symbol,
          curr,
          direction: "SHORT",
          entryPrice: curr.close,
          stopLossPrice: swingHigh6 + 0.5 * atrCurr,
          rrTarget: ALPHA_STRATEGY_SPECS[id].rrTarget,
          atrCurr,
          regime,
          htf,
          conditionsSatisfied: ["4H_BEARISH_EMA", "1H_EMA20_BELOW_EMA50", "1H_PULLBACK_TO_EMA20", "BEARISH_RECLAIM_CLOSE", "RSI_MOMENTUM_WINDOW"],
          invalidations: ["CLOSE_ABOVE_EMA50", "SWING_HIGH_BREAK"],
          evidenceScore: 60 + Math.min(25, ((c20 - curr.close) / atrCurr) * 15),
          evidenceMethodology: "Deterministic confluence count (4h bias + 1h pullback + reclaim + RSI)"
        });
        rej = sig ? null : "INVALID_LEVELS";
      }
    }
    outcomes.push({ strategyId: id, signal: sig, rejectionReason: rej });
  }

  // B. Liquidity Sweep and Reversal
  {
    const id: AlphaStrategyId = "ALPHA-LIQUIDITY-SWEEP-V1";
    const slice80 = closed1h.slice(-80);
    const liq = analyzeLiquidity(slice80, 2, 2, 0.002, 30);
    const latestSweep = liq.sweeps.find((s) => s.sweepIndex === slice80.length - 1 && s.outcome === "REJECTION");
    const currRange = curr.high - curr.low;
    const currBody = Math.abs(curr.close - curr.open);
    let sig: AlphaSignal | null = null;
    let rej: string | null = "NO_LIQUIDITY_SWEEP";

    if (latestSweep && currRange >= 0.8 * atrCurr && currBody >= 0.35 * currRange) {
      if (latestSweep.side === "sellside" && curr.close > curr.open) {
        const lowerWick = Math.min(curr.open, curr.close) - curr.low;
        if (lowerWick >= 0.35 * currRange) {
          sig = makeSignal({
            strategyId: id,
            symbol: input.symbol,
            curr,
            direction: "LONG",
            entryPrice: curr.close,
            stopLossPrice: curr.low - 0.5 * atrCurr,
            rrTarget: ALPHA_STRATEGY_SPECS[id].rrTarget,
            atrCurr,
            regime,
            htf,
            conditionsSatisfied: [`SWEEP_${latestSweep.levelType}`, "CLOSE_RECLAIMED_INSIDE_LEVEL", "BULLISH_DISPLACEMENT_BODY"],
            invalidations: ["NEW_LOW_BELOW_SWEEP_WICK"],
            evidenceScore: 62 + Math.min(25, (lowerWick / currRange) * 30),
            evidenceMethodology: "Structural liquidity sweep + wick rejection + body displacement"
          });
          rej = sig ? null : "INVALID_LEVELS";
        }
      } else if (latestSweep.side === "buyside" && curr.close < curr.open) {
        const upperWick = curr.high - Math.max(curr.open, curr.close);
        if (upperWick >= 0.35 * currRange) {
          sig = makeSignal({
            strategyId: id,
            symbol: input.symbol,
            curr,
            direction: "SHORT",
            entryPrice: curr.close,
            stopLossPrice: curr.high + 0.5 * atrCurr,
            rrTarget: ALPHA_STRATEGY_SPECS[id].rrTarget,
            atrCurr,
            regime,
            htf,
            conditionsSatisfied: [`SWEEP_${latestSweep.levelType}`, "CLOSE_RECLAIMED_INSIDE_LEVEL", "BEARISH_DISPLACEMENT_BODY"],
            invalidations: ["NEW_HIGH_ABOVE_SWEEP_WICK"],
            evidenceScore: 62 + Math.min(25, (upperWick / currRange) * 30),
            evidenceMethodology: "Structural liquidity sweep + wick rejection + body displacement"
          });
          rej = sig ? null : "INVALID_LEVELS";
        }
      }
    }
    outcomes.push({ strategyId: id, signal: sig, rejectionReason: rej });
  }

  // C. Breakout and Retest
  {
    const id: AlphaStrategyId = "ALPHA-BREAKOUT-RETEST-V1";
    let sig: AlphaSignal | null = null;
    let rej: string | null = "NO_BREAKOUT_RETEST";
    const rangeBars = closed1h.slice(-28, -4);
    const recentBars = closed1h.slice(-4, -1); // breakout happened 1-3 bars ago
    const vols = closed1h.slice(-24, -1).map((b) => b.volume ?? 0);
    const avgVol = vols.reduce((a, b) => a + b, 0) / Math.max(1, vols.length);

    if (rangeBars.length >= 20) {
      const boxHigh = Math.max(...rangeBars.map((b) => b.high));
      const boxLow = Math.min(...rangeBars.map((b) => b.low));
      const boxWidth = boxHigh - boxLow;
      if (boxWidth > 0 && boxWidth <= 7 * atrCurr) {
        const bullBo = recentBars.some((b) => b.close > boxHigh && (b.volume ?? 0) >= 1.2 * avgVol);
        const bearBo = recentBars.some((b) => b.close < boxLow && (b.volume ?? 0) >= 1.2 * avgVol);

        if (bullBo && htf.trendBias !== "BEARISH" && curr.low <= boxHigh + 0.5 * atrCurr && curr.close > boxHigh && curr.close > curr.open) {
          sig = makeSignal({
            strategyId: id,
            symbol: input.symbol,
            curr,
            direction: "LONG",
            entryPrice: curr.close,
            stopLossPrice: Math.min(curr.low, boxHigh) - 0.5 * atrCurr,
            rrTarget: ALPHA_STRATEGY_SPECS[id].rrTarget,
            atrCurr,
            regime,
            htf,
            conditionsSatisfied: ["CONSOLIDATION_RANGE_24H", "VOLUME_CONFIRMED_BREAKOUT_UP", "COMPLETED_CANDLE_RETEST_HOLD", "4H_NON_BEARISH"],
            invalidations: ["ACCEPTANCE_BACK_INSIDE_RANGE"],
            evidenceScore: 65,
            evidenceMethodology: "Range width + breakout volume + retest hold + 4h alignment"
          });
          rej = sig ? null : "INVALID_LEVELS";
        } else if (bearBo && htf.trendBias !== "BULLISH" && curr.high >= boxLow - 0.5 * atrCurr && curr.close < boxLow && curr.close < curr.open) {
          sig = makeSignal({
            strategyId: id,
            symbol: input.symbol,
            curr,
            direction: "SHORT",
            entryPrice: curr.close,
            stopLossPrice: Math.max(curr.high, boxLow) + 0.5 * atrCurr,
            rrTarget: ALPHA_STRATEGY_SPECS[id].rrTarget,
            atrCurr,
            regime,
            htf,
            conditionsSatisfied: ["CONSOLIDATION_RANGE_24H", "VOLUME_CONFIRMED_BREAKOUT_DOWN", "COMPLETED_CANDLE_RETEST_HOLD", "4H_NON_BULLISH"],
            invalidations: ["ACCEPTANCE_BACK_INSIDE_RANGE"],
            evidenceScore: 65,
            evidenceMethodology: "Range width + breakout volume + retest hold + 4h alignment"
          });
          rej = sig ? null : "INVALID_LEVELS";
        }
      }
    }
    outcomes.push({ strategyId: id, signal: sig, rejectionReason: rej });
  }

  // D. Support and Resistance Rejection
  {
    const id: AlphaStrategyId = "ALPHA-SR-REJECTION-V1";
    let sig: AlphaSignal | null = null;
    let rej: string | null = "NO_SR_REJECTION";
    const hist = closed1h.slice(-90, -1);
    const tol = 0.4 * atrCurr;
    const swingLows: number[] = [];
    const swingHighs: number[] = [];
    for (let i = 2; i < hist.length - 2; i++) {
      const b = hist[i]!;
      if (b.low <= hist[i - 1]!.low && b.low <= hist[i - 2]!.low && b.low <= hist[i + 1]!.low && b.low <= hist[i + 2]!.low) {
        swingLows.push(b.low);
      }
      if (b.high >= hist[i - 1]!.high && b.high >= hist[i - 2]!.high && b.high >= hist[i + 1]!.high && b.high >= hist[i + 2]!.high) {
        swingHighs.push(b.high);
      }
    }
    const currRange = curr.high - curr.low;
    const cRsi = rsiSeries.at(-1) ?? 50;
    const supportMatch = swingLows.find((lvl) => swingLows.filter((x) => Math.abs(x - lvl) <= tol).length >= 2 && curr.low <= lvl + 0.25 * atrCurr && curr.close > lvl);
    const resistMatch = swingHighs.find((lvl) => swingHighs.filter((x) => Math.abs(x - lvl) <= tol).length >= 2 && curr.high >= lvl - 0.25 * atrCurr && curr.close < lvl);

    if (supportMatch !== undefined && currRange > 0 && (Math.min(curr.open, curr.close) - curr.low) >= 0.45 * currRange && curr.close > curr.open && cRsi < 55 && htf.trendBias !== "BEARISH") {
      sig = makeSignal({
        strategyId: id,
        symbol: input.symbol,
        curr,
        direction: "LONG",
        entryPrice: curr.close,
        stopLossPrice: curr.low - 0.5 * atrCurr,
        rrTarget: ALPHA_STRATEGY_SPECS[id].rrTarget,
        atrCurr,
        regime,
        htf,
        conditionsSatisfied: ["MULTI_TOUCH_SUPPORT_ZONE", "LOWER_WICK_REJECTION_45PCT", "BULLISH_CLOSE", "4H_NON_BEARISH"],
        invalidations: ["CLEAN_CLOSE_BELOW_SUPPORT"],
        evidenceScore: 60,
        evidenceMethodology: "Multi-touch S/R cluster + rejection wick + 4h filter"
      });
      rej = sig ? null : "INVALID_LEVELS";
    } else if (resistMatch !== undefined && currRange > 0 && (curr.high - Math.max(curr.open, curr.close)) >= 0.45 * currRange && curr.close < curr.open && cRsi > 45 && htf.trendBias !== "BULLISH") {
      sig = makeSignal({
        strategyId: id,
        symbol: input.symbol,
        curr,
        direction: "SHORT",
        entryPrice: curr.close,
        stopLossPrice: curr.high + 0.5 * atrCurr,
        rrTarget: ALPHA_STRATEGY_SPECS[id].rrTarget,
        atrCurr,
        regime,
        htf,
        conditionsSatisfied: ["MULTI_TOUCH_RESISTANCE_ZONE", "UPPER_WICK_REJECTION_45PCT", "BEARISH_CLOSE", "4H_NON_BULLISH"],
        invalidations: ["CLEAN_CLOSE_ABOVE_RESISTANCE"],
        evidenceScore: 60,
        evidenceMethodology: "Multi-touch S/R cluster + rejection wick + 4h filter"
      });
      rej = sig ? null : "INVALID_LEVELS";
    }
    outcomes.push({ strategyId: id, signal: sig, rejectionReason: rej });
  }

  // E. Volatility Compression and Expansion
  {
    const id: AlphaStrategyId = "ALPHA-VOL-COMPRESSION-V1";
    let sig: AlphaSignal | null = null;
    let rej: string | null = "NO_VOL_COMPRESSION_EXPANSION";
    const bb = bollinger(closes, 20, 2);
    const widths: number[] = [];
    for (let i = 0; i < bb.upper.length; i++) {
      const u = bb.upper[i];
      const l = bb.lower[i];
      const m = bb.middle[i];
      if (u !== null && u !== undefined && l !== null && l !== undefined && m !== null && m !== undefined && m > 0) {
        widths.push((u - l) / m);
      }
    }
    const atrNums = atrSeries.slice(-21, -1).filter((v): v is number => v !== null && Number.isFinite(v));
    const atrPrev = atrSeries[atrSeries.length - 2];
    const bbUpperCurr = bb.upper.at(-1);
    const bbLowerCurr = bb.lower.at(-1);

    if (widths.length >= 73 && atrNums.length >= 15 && atrPrev !== null && atrPrev !== undefined && bbUpperCurr !== null && bbUpperCurr !== undefined && bbLowerCurr !== null && bbLowerCurr !== undefined) {
      const prevWidth = widths[widths.length - 2]!;
      const look72 = widths.slice(-74, -2).sort((a, b) => a - b);
      const q25 = look72[Math.floor(look72.length * 0.25)] ?? prevWidth;
      const atrMean20 = atrNums.reduce((a, b) => a + b, 0) / atrNums.length;
      const compressed = prevWidth <= q25 && atrPrev < atrMean20 * 0.95;

      const vols = closed1h.slice(-21, -1).map((b) => b.volume ?? 0);
      const avgVol = vols.reduce((a, b) => a + b, 0) / Math.max(1, vols.length);
      const currRange = curr.high - curr.low;
      const currBody = Math.abs(curr.close - curr.open);
      const expanded = currRange >= 1.5 * atrCurr && currBody >= 0.55 * currRange && (curr.volume ?? 0) >= 1.3 * avgVol;

      if (compressed && expanded) {
        if (curr.close > curr.open && curr.close > bbUpperCurr && htf.trendBias !== "BEARISH") {
          sig = makeSignal({
            strategyId: id,
            symbol: input.symbol,
            curr,
            direction: "LONG",
            entryPrice: curr.close,
            stopLossPrice: Math.min(curr.low, curr.close - 1.2 * atrCurr),
            rrTarget: ALPHA_STRATEGY_SPECS[id].rrTarget,
            atrCurr,
            regime,
            htf,
            conditionsSatisfied: ["BB_WIDTH_BOTTOM_QUARTILE", "ATR_CONTRACTION", "VOLUME_BACKED_EXPANSION", "BULLISH_BB_BREAKOUT", "4H_NON_BEARISH"],
            invalidations: ["CLOSE_BACK_INSIDE_BB_MID"],
            evidenceScore: 66,
            evidenceMethodology: "Volatility squeeze + directional displacement + volume participation"
          });
          rej = sig ? null : "INVALID_LEVELS";
        } else if (curr.close < curr.open && curr.close < bbLowerCurr && htf.trendBias !== "BULLISH") {
          sig = makeSignal({
            strategyId: id,
            symbol: input.symbol,
            curr,
            direction: "SHORT",
            entryPrice: curr.close,
            stopLossPrice: Math.max(curr.high, curr.close + 1.2 * atrCurr),
            rrTarget: ALPHA_STRATEGY_SPECS[id].rrTarget,
            atrCurr,
            regime,
            htf,
            conditionsSatisfied: ["BB_WIDTH_BOTTOM_QUARTILE", "ATR_CONTRACTION", "VOLUME_BACKED_EXPANSION", "BEARISH_BB_BREAKOUT", "4H_NON_BULLISH"],
            invalidations: ["CLOSE_BACK_INSIDE_BB_MID"],
            evidenceScore: 66,
            evidenceMethodology: "Volatility squeeze + directional displacement + volume participation"
          });
          rej = sig ? null : "INVALID_LEVELS";
        }
      }
    }
    outcomes.push({ strategyId: id, signal: sig, rejectionReason: rej });
  }

  return outcomes;
}
