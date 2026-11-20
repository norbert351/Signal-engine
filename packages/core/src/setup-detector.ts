import type { Candle, Direction } from "./index.js";
import { analyzeMarketStructure, atr, bollinger, emaSeries, isRangeBound, relativeVolume, supportResistance, trendFromEma } from "./indicators.js";
import { deterministicHexHash } from "./news-intelligence.js";

export type SetupFamily =
  | "TREND_CONTINUATION"
  | "BREAKOUT_RETEST"
  | "SR_REJECTION"
  | "MARKET_STRUCTURE_CONTINUATION"
  | "REVERSAL"
  | "VOLATILITY_EXPANSION";

export type SetupLifecycleState = "DETECTED" | "DEVELOPING" | "CONFIRMED" | "INVALIDATED" | "EXPIRED" | "EVALUATED";

export type SetupTransition = {
  from: SetupLifecycleState | null;
  to: SetupLifecycleState;
  timestamp: number;
  reason: string;
};

export type DetectedSetup = {
  setupId: string;
  family: SetupFamily;
  symbol: string;
  timeframe: string;
  direction: Direction;
  state: SetupLifecycleState;
  detectedAt: number;
  expiresAt: number;
  referencePrice: number;
  invalidationPrice: number;
  invalidationConditions: string[];
  requiredConditions: string[];
  disqualifyingConditions: string[];
  setupQualityScore: number;
  calibrationNote: "uncalibrated_deterministic_score";
  transitions: SetupTransition[];
};

const STEP_MS: Record<string, number> = {
  "1m": 60_000,
  "5m": 300_000,
  "15m": 900_000,
  "1h": 3_600_000,
  "4h": 14_400_000,
  "1d": 86_400_000
};

export function detectSetups(input: {
  symbol: string;
  timeframe: string;
  entryCandles: Candle[];
  trendCandles: Candle[];
  dataQualityState?: string;
  maxAgeBars?: number;
}): DetectedSetup[] {
  const dq = input.dataQualityState ?? "HEALTHY";
  if (["STALE", "INVALID", "UNAVAILABLE"].includes(dq)) return [];

  const entry = input.entryCandles.filter((c) => c.complete).sort((a, b) => a.closeTime - b.closeTime);
  if (entry.length < 60) return [];
  const last = entry.at(-1)!;
  const prior = entry.at(-2)!;
  const trend = input.trendCandles
    .filter((c) => c.complete && c.closeTime <= last.closeTime)
    .sort((a, b) => a.closeTime - b.closeTime);
  if (trend.length < 52) return [];

  const step = STEP_MS[input.timeframe] ?? 3_600_000;
  const maxAgeBars = input.maxAgeBars ?? 6;
  const expiresAt = last.closeTime + maxAgeBars * step;
  const htfTrend = trendFromEma(trend, 20, 50);
  const closes = entry.map((c) => c.close);
  const ema20 = emaSeries(closes, 20);
  const curEma20 = ema20.at(-1);
  const prevEma20 = ema20.at(-2);
  const curAtr = atr(entry, 14).at(-1);
  if (curEma20 == null || prevEma20 == null || curAtr == null || curAtr <= 0) return [];

  const struct = analyzeMarketStructure(entry.slice(-80), 2, 2);
  const sr = supportResistance(entry, 120, 0.005);
  const range = isRangeBound(entry.slice(0, -1), 20, 5);
  const bb = bollinger(closes, 20, 2);
  const relVol = relativeVolume(entry, 20).at(-1) ?? 1;
  const setups: DetectedSetup[] = [];

  const pushSetup = (
    family: SetupFamily,
    direction: Direction,
    invalidationPrice: number,
    requiredConditions: string[],
    quality: number,
    confirmed: boolean
  ) => {
    const setupId = `stp_${deterministicHexHash(`${input.symbol}:${input.timeframe}:${family}:${direction}:${last.closeTime}`).slice(0, 20)}`;
    const state: SetupLifecycleState = confirmed ? "CONFIRMED" : "DETECTED";
    const transitions: SetupTransition[] = [
      { from: null, to: "DETECTED", timestamp: last.closeTime, reason: `${family} conditions detected` }
    ];
    if (confirmed) {
      transitions.push({ from: "DETECTED", to: "CONFIRMED", timestamp: last.closeTime, reason: "Closed-candle trigger confirmed" });
    }
    setups.push({
      setupId,
      family,
      symbol: input.symbol,
      timeframe: input.timeframe,
      direction,
      state,
      detectedAt: last.closeTime,
      expiresAt,
      referencePrice: last.close,
      invalidationPrice,
      invalidationConditions: [`Close ${direction === "LONG" ? "below" : "above"} ${invalidationPrice.toFixed(6)}`],
      requiredConditions,
      disqualifyingConditions: ["Data quality STALE/INVALID/UNAVAILABLE", "Setup expired before evaluation"],
      setupQualityScore: Math.max(0, Math.min(100, Math.round(quality))),
      calibrationNote: "uncalibrated_deterministic_score",
      transitions
    });
  };

  // 1. TREND_CONTINUATION
  if (htfTrend !== "range") {
    const dir: Direction = htfTrend === "up" ? "LONG" : "SHORT";
    const pulled =
      dir === "LONG"
        ? prior.low <= prevEma20 * 1.002 && last.close > curEma20 && last.close > last.open
        : prior.high >= prevEma20 * 0.998 && last.close < curEma20 && last.close < last.open;
    if (pulled) {
      const inv = dir === "LONG" ? last.close - curAtr * 1.5 : last.close + curAtr * 1.5;
      pushSetup("TREND_CONTINUATION", dir, inv, ["HTF EMA aligned", "Pullback & reclaim of EMA20"], 72, true);
    }
  }

  // 2. BREAKOUT_RETEST
  if (htfTrend !== "range" && range.high > range.low) {
    const dir: Direction = htfTrend === "up" ? "LONG" : "SHORT";
    const tol = curAtr * 0.25;
    if (dir === "LONG" && prior.close > range.high && last.low <= range.high + tol && last.close > range.high) {
      pushSetup("BREAKOUT_RETEST", "LONG", range.high - tol, ["Range breakout", "Retest held above ceiling"], 70, true);
    } else if (dir === "SHORT" && prior.close < range.low && last.high >= range.low - tol && last.close < range.low) {
      pushSetup("BREAKOUT_RETEST", "SHORT", range.low + tol, ["Range breakdown", "Retest held below floor"], 70, true);
    }
  }

  // 3. SR_REJECTION
  if (htfTrend !== "range") {
    const dir: Direction = htfTrend === "up" ? "LONG" : "SHORT";
    const tol = curAtr * 0.5;
    if (dir === "LONG") {
      const sup = sr.supports.find((s) => last.low <= s.price + tol && last.close > s.price && last.close > last.open);
      if (sup) pushSetup("SR_REJECTION", "LONG", sup.price - curAtr * 0.25, ["Support cluster rejection"], 68, true);
    } else {
      const res = sr.resistances.find((r) => last.high >= r.price - tol && last.close < r.price && last.close < last.open);
      if (res) pushSetup("SR_REJECTION", "SHORT", res.price + curAtr * 0.25, ["Resistance cluster rejection"], 68, true);
    }
  }

  // 4. MARKET_STRUCTURE_CONTINUATION
  const recentBos = struct.events.filter((e) => e.type === "BOS_UP" || e.type === "BOS_DOWN").at(-1);
  if (recentBos && entry.slice(-80).length - 1 - recentBos.index <= 6) {
    const dir: Direction = recentBos.type === "BOS_UP" ? "LONG" : "SHORT";
    const inv =
      dir === "LONG"
        ? struct.protectedLow?.price ?? last.close - curAtr * 1.5
        : struct.protectedHigh?.price ?? last.close + curAtr * 1.5;
    pushSetup("MARKET_STRUCTURE_CONTINUATION", dir, inv, [`Recent ${recentBos.type} confirmed`], 74, true);
  }

  // 5. REVERSAL
  const recentChoch = struct.events.filter((e) => e.type === "CHOCH_UP" || e.type === "CHOCH_DOWN").at(-1);
  if (recentChoch && entry.slice(-80).length - 1 - recentChoch.index <= 6) {
    const dir: Direction = recentChoch.type === "CHOCH_UP" ? "LONG" : "SHORT";
    const inv =
      dir === "LONG"
        ? struct.lastSwingLow?.price ?? last.close - curAtr * 1.5
        : struct.lastSwingHigh?.price ?? last.close + curAtr * 1.5;
    pushSetup("REVERSAL", dir, inv, [`Recent ${recentChoch.type} structural shift`], 62, true);
  }

  // 6. VOLATILITY_EXPANSION
  const upper = bb.upper.at(-1);
  const lower = bb.lower.at(-1);
  if (upper != null && lower != null && relVol >= 1.2 && htfTrend !== "range") {
    if (htfTrend === "up" && last.close > upper) {
      pushSetup("VOLATILITY_EXPANSION", "LONG", last.close - curAtr * 1.5, ["BB upper expansion", `relVol=${relVol.toFixed(2)}`], 71, true);
    } else if (htfTrend === "down" && last.close < lower) {
      pushSetup("VOLATILITY_EXPANSION", "SHORT", last.close + curAtr * 1.5, ["BB lower expansion", `relVol=${relVol.toFixed(2)}`], 71, true);
    }
  }

  return setups;
}

export function advanceSetupLifecycle(
  setup: DetectedSetup,
  bar: Candle,
  action: "EVALUATE" | "TICK" = "TICK"
): DetectedSetup {
  if (setup.state === "INVALIDATED" || setup.state === "EXPIRED" || setup.state === "EVALUATED") {
    return setup;
  }
  if (bar.closeTime > setup.expiresAt) {
    return {
      ...setup,
      state: "EXPIRED",
      transitions: [...setup.transitions, { from: setup.state, to: "EXPIRED", timestamp: bar.closeTime, reason: "Max setup age exceeded" }]
    };
  }
  const invalidated =
    (setup.direction === "LONG" && bar.close < setup.invalidationPrice) ||
    (setup.direction === "SHORT" && bar.close > setup.invalidationPrice);
  if (invalidated) {
    return {
      ...setup,
      state: "INVALIDATED",
      transitions: [
        ...setup.transitions,
        { from: setup.state, to: "INVALIDATED", timestamp: bar.closeTime, reason: `Closed beyond invalidation ${setup.invalidationPrice}` }
      ]
    };
  }
  if (action === "EVALUATE") {
    return {
      ...setup,
      state: "EVALUATED",
      transitions: [...setup.transitions, { from: setup.state, to: "EVALUATED", timestamp: bar.closeTime, reason: "Evaluated by strategy engine" }]
    };
  }
  return setup;
}
