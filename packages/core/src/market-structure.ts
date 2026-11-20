import type { Candle } from "./index.js";
import { atr, emaSeries, findSwings } from "./indicators.js";

export type LiquidityLevelType = "EQH" | "EQL" | "PDH" | "PDL" | "PWH" | "PWL" | "SWING_HIGH" | "SWING_LOW";

export type LiquidityLevel = {
  type: LiquidityLevelType;
  side: "buyside" | "sellside";
  price: number;
  touches: number;
  confirmedAtTime: number;
  swept: boolean;
};

export type LiquiditySweepEvent = {
  levelType: LiquidityLevelType;
  side: "buyside" | "sellside";
  levelPrice: number;
  sweepIndex: number;
  sweepTime: number;
  wickExtreme: number;
  closePrice: number;
  outcome: "REJECTION" | "CONTINUATION";
};

export type SupplyDemandZone = {
  type: "SUPPLY" | "DEMAND";
  upper: number;
  lower: number;
  midpoint: number;
  originIndex: number;
  originTime: number;
  retests: number;
  mitigated: boolean;
  invalidated: boolean;
};

export type CandlestickPatternType =
  | "BULLISH_PIN_BAR"
  | "BEARISH_PIN_BAR"
  | "BULLISH_ENGULFING"
  | "BEARISH_ENGULFING"
  | "INSIDE_BAR"
  | "OUTSIDE_BAR"
  | "BULLISH_DISPLACEMENT"
  | "BEARISH_DISPLACEMENT";

export type CandlestickPatternEvent = {
  pattern: CandlestickPatternType;
  index: number;
  time: number;
  direction: "BULLISH" | "BEARISH" | "NEUTRAL";
};

export type TrendDiagnostics = {
  emaFast: number | null;
  emaSlow: number | null;
  emaFastSlopeAtr: number | null;
  emaSlowSlopeAtr: number | null;
  priceDistanceEmaFastAtr: number | null;
  alignment: "BULLISH_ALIGNED" | "BEARISH_ALIGNED" | "TRANSITIONING" | "FLAT" | "INSUFFICIENT_DATA";
};

export function computeTrendDiagnostics(candles: Candle[], fastPeriod = 20, slowPeriod = 50, atrPeriod = 14): TrendDiagnostics {
  if (candles.length < slowPeriod + 3) {
    return {
      emaFast: null,
      emaSlow: null,
      emaFastSlopeAtr: null,
      emaSlowSlopeAtr: null,
      priceDistanceEmaFastAtr: null,
      alignment: "INSUFFICIENT_DATA"
    };
  }
  const closes = candles.map((c) => c.close);
  const fast = emaSeries(closes, fastPeriod);
  const slow = emaSeries(closes, slowPeriod);
  const atrs = atr(candles, atrPeriod);
  const ef = fast.at(-1);
  const efPrev = fast.at(-4);
  const es = slow.at(-1);
  const esPrev = slow.at(-4);
  const curAtr = atrs.at(-1);
  const lastClose = closes.at(-1)!;
  if (ef == null || efPrev == null || es == null || esPrev == null || curAtr == null || curAtr <= 0) {
    return {
      emaFast: ef ?? null,
      emaSlow: es ?? null,
      emaFastSlopeAtr: null,
      emaSlowSlopeAtr: null,
      priceDistanceEmaFastAtr: null,
      alignment: "INSUFFICIENT_DATA"
    };
  }
  const fastSlope = Number(((ef - efPrev) / (3 * curAtr)).toFixed(4));
  const slowSlope = Number(((es - esPrev) / (3 * curAtr)).toFixed(4));
  const distFast = Number(((lastClose - ef) / curAtr).toFixed(4));

  let alignment: TrendDiagnostics["alignment"] = "TRANSITIONING";
  if (ef > es && lastClose > ef && fastSlope > 0.02) alignment = "BULLISH_ALIGNED";
  else if (ef < es && lastClose < ef && fastSlope < -0.02) alignment = "BEARISH_ALIGNED";
  else if (Math.abs(fastSlope) <= 0.02 && Math.abs(slowSlope) <= 0.02) alignment = "FLAT";

  return {
    emaFast: Number(ef.toFixed(6)),
    emaSlow: Number(es.toFixed(6)),
    emaFastSlopeAtr: fastSlope,
    emaSlowSlopeAtr: slowSlope,
    priceDistanceEmaFastAtr: distFast,
    alignment
  };
}

function utcDayKey(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

function utcWeekKey(ms: number): string {
  const d = new Date(ms);
  const day = d.getUTCDay() || 7;
  const monday = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - day + 1));
  return monday.toISOString().slice(0, 10);
}

export function analyzeLiquidity(
  candles: Candle[],
  left = 2,
  right = 2,
  tolerancePct = 0.002,
  sweepLookback = 30
): { levels: LiquidityLevel[]; sweeps: LiquiditySweepEvent[] } {
  if (candles.length < left + right + 3) return { levels: [], sweeps: [] };
  const swings = findSwings(candles, left, right);
  const levels: LiquidityLevel[] = [];
  const lastCandle = candles.at(-1)!;

  // Equal highs & equal lows from confirmed swings
  const highs = swings.filter((s) => s.type === "high");
  const lows = swings.filter((s) => s.type === "low");

  const eqHighClusters: Array<{ price: number; touches: number; confirmedAtTime: number }> = [];
  for (const h of highs) {
    const confTime = candles[h.index + right]?.closeTime ?? h.time;
    const match = eqHighClusters.find((c) => Math.abs(c.price - h.price) / c.price <= tolerancePct);
    if (match) {
      match.price = (match.price * match.touches + h.price) / (match.touches + 1);
      match.touches += 1;
      match.confirmedAtTime = Math.max(match.confirmedAtTime, confTime);
    } else {
      eqHighClusters.push({ price: h.price, touches: 1, confirmedAtTime: confTime });
    }
  }
  for (const c of eqHighClusters) {
    levels.push({
      type: c.touches >= 2 ? "EQH" : "SWING_HIGH",
      side: "buyside",
      price: c.price,
      touches: c.touches,
      confirmedAtTime: c.confirmedAtTime,
      swept: false
    });
  }

  const eqLowClusters: Array<{ price: number; touches: number; confirmedAtTime: number }> = [];
  for (const l of lows) {
    const confTime = candles[l.index + right]?.closeTime ?? l.time;
    const match = eqLowClusters.find((c) => Math.abs(c.price - l.price) / c.price <= tolerancePct);
    if (match) {
      match.price = (match.price * match.touches + l.price) / (match.touches + 1);
      match.touches += 1;
      match.confirmedAtTime = Math.max(match.confirmedAtTime, confTime);
    } else {
      eqLowClusters.push({ price: l.price, touches: 1, confirmedAtTime: confTime });
    }
  }
  for (const c of eqLowClusters) {
    levels.push({
      type: c.touches >= 2 ? "EQL" : "SWING_LOW",
      side: "sellside",
      price: c.price,
      touches: c.touches,
      confirmedAtTime: c.confirmedAtTime,
      swept: false
    });
  }

  // Prior completed UTC Day High/Low (PDH / PDL)
  const curDay = utcDayKey(lastCandle.openTime);
  const prevDays = new Map<string, { high: number; low: number; closeTime: number }>();
  for (const c of candles) {
    const dk = utcDayKey(c.openTime);
    if (dk === curDay) continue;
    const cur = prevDays.get(dk);
    if (!cur) prevDays.set(dk, { high: c.high, low: c.low, closeTime: c.closeTime });
    else {
      cur.high = Math.max(cur.high, c.high);
      cur.low = Math.min(cur.low, c.low);
      cur.closeTime = Math.max(cur.closeTime, c.closeTime);
    }
  }
  const prevDayKeys = [...prevDays.keys()].sort();
  if (prevDayKeys.length > 0) {
    const pd = prevDays.get(prevDayKeys.at(-1)!)!;
    levels.push({ type: "PDH", side: "buyside", price: pd.high, touches: 1, confirmedAtTime: pd.closeTime, swept: false });
    levels.push({ type: "PDL", side: "sellside", price: pd.low, touches: 1, confirmedAtTime: pd.closeTime, swept: false });
  }

  // Prior completed UTC Week High/Low (PWH / PWL)
  const curWeek = utcWeekKey(lastCandle.openTime);
  const prevWeeks = new Map<string, { high: number; low: number; closeTime: number }>();
  for (const c of candles) {
    const wk = utcWeekKey(c.openTime);
    if (wk === curWeek) continue;
    const cur = prevWeeks.get(wk);
    if (!cur) prevWeeks.set(wk, { high: c.high, low: c.low, closeTime: c.closeTime });
    else {
      cur.high = Math.max(cur.high, c.high);
      cur.low = Math.min(cur.low, c.low);
      cur.closeTime = Math.max(cur.closeTime, c.closeTime);
    }
  }
  const prevWeekKeys = [...prevWeeks.keys()].sort();
  if (prevWeekKeys.length > 0) {
    const pw = prevWeeks.get(prevWeekKeys.at(-1)!)!;
    levels.push({ type: "PWH", side: "buyside", price: pw.high, touches: 1, confirmedAtTime: pw.closeTime, swept: false });
    levels.push({ type: "PWL", side: "sellside", price: pw.low, touches: 1, confirmedAtTime: pw.closeTime, swept: false });
  }

  // Causal sweep detection on recent bars strictly after level confirmation
  const sweeps: LiquiditySweepEvent[] = [];
  const startIdx = Math.max(0, candles.length - sweepLookback);
  for (const lvl of levels) {
    for (let i = startIdx; i < candles.length; i++) {
      const c = candles[i]!;
      if (c.closeTime <= lvl.confirmedAtTime) continue;
      if (lvl.side === "buyside" && c.high > lvl.price) {
        lvl.swept = true;
        sweeps.push({
          levelType: lvl.type,
          side: lvl.side,
          levelPrice: lvl.price,
          sweepIndex: i,
          sweepTime: c.closeTime,
          wickExtreme: c.high,
          closePrice: c.close,
          outcome: c.close < lvl.price ? "REJECTION" : "CONTINUATION"
        });
        break;
      }
      if (lvl.side === "sellside" && c.low < lvl.price) {
        lvl.swept = true;
        sweeps.push({
          levelType: lvl.type,
          side: lvl.side,
          levelPrice: lvl.price,
          sweepIndex: i,
          sweepTime: c.closeTime,
          wickExtreme: c.low,
          closePrice: c.close,
          outcome: c.close > lvl.price ? "REJECTION" : "CONTINUATION"
        });
        break;
      }
    }
  }

  return { levels, sweeps: sweeps.sort((a, b) => a.sweepIndex - b.sweepIndex) };
}

export function detectSupplyDemandZones(candles: Candle[], lookback = 120, atrPeriod = 14): SupplyDemandZone[] {
  if (candles.length < atrPeriod + 5) return [];
  const atrs = atr(candles, atrPeriod);
  const start = Math.max(1, candles.length - lookback);
  const zones: SupplyDemandZone[] = [];

  for (let i = start; i < candles.length - 1; i++) {
    const origin = candles[i - 1]!;
    const impulse = candles[i]!;
    const curAtr = atrs[i];
    if (curAtr == null || curAtr <= 0) continue;
    const impulseBody = Math.abs(impulse.close - impulse.open);
    if (impulseBody < 1.3 * curAtr) continue;

    if (impulse.close > impulse.open && origin.close <= origin.open) {
      // Bullish displacement from bearish/base origin candle -> DEMAND zone
      const zone: SupplyDemandZone = {
        type: "DEMAND",
        upper: Math.max(origin.open, origin.close),
        lower: origin.low,
        midpoint: (Math.max(origin.open, origin.close) + origin.low) / 2,
        originIndex: i - 1,
        originTime: origin.closeTime,
        retests: 0,
        mitigated: false,
        invalidated: false
      };
      for (let j = i + 1; j < candles.length; j++) {
        const bar = candles[j]!;
        if (bar.close < zone.lower) {
          zone.invalidated = true;
          break;
        }
        if (bar.low <= zone.upper && bar.high >= zone.lower) {
          zone.mitigated = true;
          zone.retests += 1;
        }
      }
      zones.push(zone);
    } else if (impulse.close < impulse.open && origin.close >= origin.open) {
      // Bearish displacement from bullish/base origin candle -> SUPPLY zone
      const zone: SupplyDemandZone = {
        type: "SUPPLY",
        upper: origin.high,
        lower: Math.min(origin.open, origin.close),
        midpoint: (origin.high + Math.min(origin.open, origin.close)) / 2,
        originIndex: i - 1,
        originTime: origin.closeTime,
        retests: 0,
        mitigated: false,
        invalidated: false
      };
      for (let j = i + 1; j < candles.length; j++) {
        const bar = candles[j]!;
        if (bar.close > zone.upper) {
          zone.invalidated = true;
          break;
        }
        if (bar.high >= zone.lower && bar.low <= zone.upper) {
          zone.mitigated = true;
          zone.retests += 1;
        }
      }
      zones.push(zone);
    }
  }

  return zones.filter((z) => !z.invalidated).slice(-12);
}

export function detectCandlestickPatterns(candles: Candle[], atrPeriod = 14, lookback = 20): CandlestickPatternEvent[] {
  if (candles.length < 2) return [];
  const atrs = atr(candles, atrPeriod);
  const start = Math.max(1, candles.length - lookback);
  const events: CandlestickPatternEvent[] = [];

  for (let i = start; i < candles.length; i++) {
    const prev = candles[i - 1]!;
    const cur = candles[i]!;
    const range = cur.high - cur.low;
    if (range <= 0) continue;
    const body = Math.abs(cur.close - cur.open);
    const upperWick = cur.high - Math.max(cur.open, cur.close);
    const lowerWick = Math.min(cur.open, cur.close) - cur.low;
    const bodyRatio = body / range;
    const curAtr = atrs[i];

    // Pin bars (per Candlestick Trading Bible)
    if (body > 0 && lowerWick >= 2 * body && upperWick <= 0.5 * body && Math.min(cur.open, cur.close) >= cur.low + range * 0.6) {
      events.push({ pattern: "BULLISH_PIN_BAR", index: i, time: cur.closeTime, direction: "BULLISH" });
    }
    if (body > 0 && upperWick >= 2 * body && lowerWick <= 0.5 * body && Math.max(cur.open, cur.close) <= cur.high - range * 0.6) {
      events.push({ pattern: "BEARISH_PIN_BAR", index: i, time: cur.closeTime, direction: "BEARISH" });
    }

    // Engulfing
    if (prev.close < prev.open && cur.close > cur.open && cur.open <= prev.close && cur.close >= prev.open) {
      events.push({ pattern: "BULLISH_ENGULFING", index: i, time: cur.closeTime, direction: "BULLISH" });
    }
    if (prev.close > prev.open && cur.close < cur.open && cur.open >= prev.close && cur.close <= prev.open) {
      events.push({ pattern: "BEARISH_ENGULFING", index: i, time: cur.closeTime, direction: "BEARISH" });
    }

    // Inside / Outside bar
    if (cur.high <= prev.high && cur.low >= prev.low) {
      events.push({ pattern: "INSIDE_BAR", index: i, time: cur.closeTime, direction: "NEUTRAL" });
    } else if (cur.high > prev.high && cur.low < prev.low) {
      events.push({ pattern: "OUTSIDE_BAR", index: i, time: cur.closeTime, direction: "NEUTRAL" });
    }

    // Strong displacement
    if (curAtr != null && curAtr > 0 && body >= 1.2 * curAtr && bodyRatio >= 0.65) {
      events.push({
        pattern: cur.close > cur.open ? "BULLISH_DISPLACEMENT" : "BEARISH_DISPLACEMENT",
        index: i,
        time: cur.closeTime,
        direction: cur.close > cur.open ? "BULLISH" : "BEARISH"
      });
    }
  }

  return events;
}
