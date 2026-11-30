import { donchianAtrSeries, donchianEmaSeries, type DonchianSanitizedBar } from "./donchian-swing.js";

export type CausalPivot = {
  type: "HIGH" | "LOW";
  pivotIndex: number;
  pivotTime: number;
  confirmedAtIndex: number;
  confirmedAtTime: number;
  price: number;
};

export type StructureBreakEvent = {
  type: "BOS_BULL" | "BOS_BEAR" | "CHOCH_BULL" | "CHOCH_BEAR" | "LIQUIDITY_SWEEP_BULL" | "LIQUIDITY_SWEEP_BEAR";
  barIndex: number;
  barTime: number;
  brokenLevel: number;
  confirmedPivotTime: number;
};

export type FairValueGapZone = {
  direction: "BULLISH" | "BEARISH";
  upper: number;
  lower: number;
  createdAtIndex: number;
  createdAtTime: number;
  mitigated: boolean;
};

export type CausalStructureSummary = {
  pivots: CausalPivot[];
  events: StructureBreakEvent[];
  fvgs: FairValueGapZone[];
  trendBias: 1 | -1 | 0;
  latestEvent: StructureBreakEvent | null;
  nearestSupport: number | null;
  nearestResistance: number | null;
};

/**
 * Detect causal pivots, BOS, ChoCH, liquidity sweeps, and FVGs with zero lookahead:
 * A pivot at index p is ONLY eligible at index >= p + rightBars.
 */
export function analyzeCausalMarketStructure(
  bars: readonly DonchianSanitizedBar[],
  leftBars = 3,
  rightBars = 3
): CausalStructureSummary {
  const n = bars.length;
  if (n < leftBars + rightBars + 20) {
    return { pivots: [], events: [], fvgs: [], trendBias: 0, latestEvent: null, nearestSupport: null, nearestResistance: null };
  }

  const closes = bars.map((b) => b.close);
  const ema20 = donchianEmaSeries(closes, 20);
  const ema50 = donchianEmaSeries(closes, 50);
  const atr = donchianAtrSeries(bars, 14);

  const pivots: CausalPivot[] = [];
  const events: StructureBreakEvent[] = [];
  const fvgs: FairValueGapZone[] = [];

  let lastConfirmedHigh: CausalPivot | null = null;
  let lastConfirmedLow: CausalPivot | null = null;
  let trendBias: 1 | -1 | 0 = 0;

  for (let i = leftBars + rightBars; i < n; i++) {
    const p = i - rightBars;
    const cand = bars[p]!;
    let isSwingHigh = true;
    let isSwingLow = true;
    for (let k = p - leftBars; k <= p + rightBars; k++) {
      if (k === p) continue;
      if (bars[k]!.high >= cand.high) isSwingHigh = false;
      if (bars[k]!.low <= cand.low) isSwingLow = false;
    }
    if (isSwingHigh) {
      const piv: CausalPivot = {
        type: "HIGH",
        pivotIndex: p,
        pivotTime: cand.openTime,
        confirmedAtIndex: i,
        confirmedAtTime: bars[i]!.openTime,
        price: cand.high
      };
      pivots.push(piv);
      lastConfirmedHigh = piv;
    }
    if (isSwingLow) {
      const piv: CausalPivot = {
        type: "LOW",
        pivotIndex: p,
        pivotTime: cand.openTime,
        confirmedAtIndex: i,
        confirmedAtTime: bars[i]!.openTime,
        price: cand.low
      };
      pivots.push(piv);
      lastConfirmedLow = piv;
    }

    const b = bars[i]!;
    // Objective 3-bar Fair Value Gap (complete at bar i)
    if (i >= 2) {
      const b0 = bars[i - 2]!;
      if (b.low > b0.high && (b.low - b0.high) >= 0.25 * atr[i]!) {
        fvgs.push({
          direction: "BULLISH",
          upper: b.low,
          lower: b0.high,
          createdAtIndex: i,
          createdAtTime: b.openTime,
          mitigated: false
        });
      } else if (b.high < b0.low && (b0.low - b.high) >= 0.25 * atr[i]!) {
        fvgs.push({
          direction: "BEARISH",
          upper: b0.low,
          lower: b.high,
          createdAtIndex: i,
          createdAtTime: b.openTime,
          mitigated: false
        });
      }
    }

    for (const f of fvgs) {
      if (!f.mitigated && f.createdAtIndex < i) {
        if (f.direction === "BULLISH" && b.low <= f.upper) f.mitigated = true;
        if (f.direction === "BEARISH" && b.high >= f.lower) f.mitigated = true;
      }
    }

    if (lastConfirmedHigh && b.close > lastConfirmedHigh.price) {
      const evType = trendBias === -1 ? "CHOCH_BULL" : "BOS_BULL";
      events.push({
        type: evType,
        barIndex: i,
        barTime: b.openTime,
        brokenLevel: lastConfirmedHigh.price,
        confirmedPivotTime: lastConfirmedHigh.confirmedAtTime
      });
      trendBias = 1;
      lastConfirmedHigh = null;
    } else if (lastConfirmedHigh && b.high > lastConfirmedHigh.price && b.close < lastConfirmedHigh.price) {
      events.push({
        type: "LIQUIDITY_SWEEP_BEAR",
        barIndex: i,
        barTime: b.openTime,
        brokenLevel: lastConfirmedHigh.price,
        confirmedPivotTime: lastConfirmedHigh.confirmedAtTime
      });
    }

    if (lastConfirmedLow && b.close < lastConfirmedLow.price) {
      const evType = trendBias === 1 ? "CHOCH_BEAR" : "BOS_BEAR";
      events.push({
        type: evType,
        barIndex: i,
        barTime: b.openTime,
        brokenLevel: lastConfirmedLow.price,
        confirmedPivotTime: lastConfirmedLow.confirmedAtTime
      });
      trendBias = -1;
      lastConfirmedLow = null;
    } else if (lastConfirmedLow && b.low < lastConfirmedLow.price && b.close > lastConfirmedLow.price) {
      events.push({
        type: "LIQUIDITY_SWEEP_BULL",
        barIndex: i,
        barTime: b.openTime,
        brokenLevel: lastConfirmedLow.price,
        confirmedPivotTime: lastConfirmedLow.confirmedAtTime
      });
    }
  }

  const finalBias: 1 | -1 | 0 =
    trendBias !== 0 ? trendBias : ema20[n - 1]! > ema50[n - 1]! ? 1 : ema20[n - 1]! < ema50[n - 1]! ? -1 : 0;

  return {
    pivots,
    events,
    fvgs,
    trendBias: finalBias,
    latestEvent: events.length > 0 ? events[events.length - 1]! : null,
    nearestSupport: lastConfirmedLow ? lastConfirmedLow.price : null,
    nearestResistance: lastConfirmedHigh ? lastConfirmedHigh.price : null
  };
}

export type MultiTimeframeAlignment = {
  primaryTimeframe: "15m" | "1h" | "4h" | "1d";
  primaryBias: 1 | -1 | 0;
  higherTimeframes: Record<string, 1 | -1 | 0>;
  alignedWithAllHtf: boolean;
  disagreements: string[];
};

export function evaluateMtfAlignment(input: {
  primaryTimeframe: "15m" | "1h" | "4h" | "1d";
  biasesByTimeframe: Partial<Record<"15m" | "1h" | "4h" | "1d", 1 | -1 | 0>>;
}): MultiTimeframeAlignment {
  const map: Record<"15m" | "1h" | "4h" | "1d", Array<"15m" | "1h" | "4h" | "1d">> = {
    "15m": ["1h", "4h"],
    "1h": ["4h", "1d"],
    "4h": ["1d"],
    "1d": ["1d"]
  };
  const primaryBias = input.biasesByTimeframe[input.primaryTimeframe] ?? 0;
  const htfList = map[input.primaryTimeframe];
  const higherTimeframes: Record<string, 1 | -1 | 0> = {};
  const disagreements: string[] = [];

  for (const htf of htfList) {
    const b = input.biasesByTimeframe[htf] ?? 0;
    higherTimeframes[htf] = b;
    if (primaryBias !== 0 && b !== 0 && primaryBias !== b) {
      disagreements.push(`${input.primaryTimeframe}(${primaryBias}) vs ${htf}(${b})`);
    }
  }

  return {
    primaryTimeframe: input.primaryTimeframe,
    primaryBias,
    higherTimeframes,
    alignedWithAllHtf: primaryBias !== 0 && disagreements.length === 0,
    disagreements
  };
}
