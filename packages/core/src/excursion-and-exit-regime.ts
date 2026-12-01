import { TIMEFRAME_PERIOD_MS, type MarketTimeframe } from "./data-integrity.js";
import type { DonchianBarInput } from "./donchian-swing.js";
import { donchianSanitizeOrEmpty } from "./nextgen-helpers.js";
import { classifyMarketRegimes } from "./regime-intelligence.js";

export type ReconstructionStatus =
  | "RECONSTRUCTED"
  | "PARTIALLY_RECONSTRUCTED"
  | "UNAVAILABLE"
  | "INTRABAR_ORDER_AMBIGUOUS"
  | "INSUFFICIENT_CANDLE_DATA"
  | "INVALID_TRADE_LIFECYCLE";

export type MetricExcursionStatus = "EXACT" | "BOUNDED" | "AMBIGUOUS" | "UNAVAILABLE";

export type EntryBoundarySemantics = "OPEN" | "CLOSE" | "INTRABAR";

export type ExcursionReconstructionResult = {
  reconstructionVersion: "excursion-v2";
  reconstructionStatus: ReconstructionStatus;
  mfePrice: number | null;
  maePrice: number | null;
  mfeR: number | null;
  maeR: number | null;
  mfeStatus: MetricExcursionStatus;
  maeStatus: MetricExcursionStatus;
  mfeLowerBoundR: number | null;
  mfeUpperBoundR: number | null;
  maeLowerBoundR: number | null;
  maeUpperBoundR: number | null;
  initialRiskPrice: number | null;
  sourceCandleCount: number;
  firstIncludedCandleTime: string | null;
  lastIncludedCandleTime: string | null;
  missingCandleCount: number;
  ambiguityReason: string | null;
  missingDataReason: string | null;
  excursionReason: string;
};

export type ExitRegimeReconstructionResult = {
  exitRegime: string | null;
  exitRegimeTimestamp: string | null;
  exitRegimeEngineVersion: "regime-intelligence-v1";
  exitRegimeStatus: "RECONSTRUCTED" | "INSUFFICIENT_CANDLE_DATA" | "UNAVAILABLE";
  exitRegimeReason: string;
};

function round6(n: number): number {
  return Number(n.toFixed(6));
}

function round4(n: number): number {
  return Number(n.toFixed(4));
}

function barExcursions(
  bars: readonly DonchianBarInput[],
  direction: "LONG" | "SHORT",
  entryPrice: number,
  initialRisk: number
): { mfePrice: number; maePrice: number; mfeR: number; maeR: number } {
  if (bars.length === 0) {
    return { mfePrice: 0, maePrice: 0, mfeR: 0, maeR: 0 };
  }
  let maxHigh = -Infinity;
  let minLow = Infinity;
  for (const b of bars) {
    if (b.high > maxHigh) maxHigh = b.high;
    if (b.low < minLow) minLow = b.low;
  }
  const mfePrice =
    direction === "LONG" ? Math.max(0, maxHigh - entryPrice) : Math.max(0, entryPrice - minLow);
  const maePrice =
    direction === "LONG" ? Math.max(0, entryPrice - minLow) : Math.max(0, maxHigh - entryPrice);
  return {
    mfePrice: round6(mfePrice),
    maePrice: round6(maePrice),
    mfeR: round4(mfePrice / initialRisk),
    maeR: round4(maePrice / initialRisk)
  };
}

/**
 * Reconstructs MFE and MAE with strict entry/exit boundary semantics:
 * - TIME exits (closed at end of exit candle) yield EXACT MFE/MAE when entry=OPEN & no missing bars.
 * - SL / TP exits (triggered intrabar during exit candle) never treat post-exit exit-candle wicks as exact;
 *   they compute defensible [lowerBoundR, upperBoundR] intervals (BOUNDED) unless LTF candles resolve order.
 * - AMBIGUOUS_SL exits are marked AMBIGUOUS with null exact R and conservative bounds.
 */
export function reconstructTradeExcursion(input: {
  direction: "LONG" | "SHORT";
  entryPrice: number;
  initialStopPrice: number;
  targetPrice?: number | null;
  entryTimeMs: number;
  exitTimeMs: number;
  exitReason?: string | null;
  entryBoundary?: EntryBoundarySemantics;
  timeframe: MarketTimeframe;
  candles: readonly DonchianBarInput[];
  ltfCandles?: readonly DonchianBarInput[];
}): ExcursionReconstructionResult {
  const entryBoundary = input.entryBoundary ?? "OPEN";

  if (
    !Number.isFinite(input.entryPrice) ||
    input.entryPrice <= 0 ||
    !Number.isFinite(input.initialStopPrice) ||
    input.initialStopPrice <= 0 ||
    !Number.isFinite(input.entryTimeMs) ||
    !Number.isFinite(input.exitTimeMs) ||
    input.exitTimeMs < input.entryTimeMs
  ) {
    return {
      reconstructionVersion: "excursion-v2",
      reconstructionStatus: "INVALID_TRADE_LIFECYCLE",
      mfePrice: null,
      maePrice: null,
      mfeR: null,
      maeR: null,
      mfeStatus: "UNAVAILABLE",
      maeStatus: "UNAVAILABLE",
      mfeLowerBoundR: null,
      mfeUpperBoundR: null,
      maeLowerBoundR: null,
      maeUpperBoundR: null,
      initialRiskPrice: null,
      sourceCandleCount: 0,
      firstIncludedCandleTime: null,
      lastIncludedCandleTime: null,
      missingCandleCount: 0,
      ambiguityReason: null,
      missingDataReason: "INVALID_ENTRY_STOP_OR_TIMESTAMPS",
      excursionReason: "INVALID_TRADE_LIFECYCLE"
    };
  }

  const initialRisk = Math.abs(input.entryPrice - input.initialStopPrice);
  if (initialRisk <= 1e-12) {
    return {
      reconstructionVersion: "excursion-v2",
      reconstructionStatus: "INVALID_TRADE_LIFECYCLE",
      mfePrice: null,
      maePrice: null,
      mfeR: null,
      maeR: null,
      mfeStatus: "UNAVAILABLE",
      maeStatus: "UNAVAILABLE",
      mfeLowerBoundR: null,
      mfeUpperBoundR: null,
      maeLowerBoundR: null,
      maeUpperBoundR: null,
      initialRiskPrice: 0,
      sourceCandleCount: 0,
      firstIncludedCandleTime: null,
      lastIncludedCandleTime: null,
      missingCandleCount: 0,
      ambiguityReason: null,
      missingDataReason: "ZERO_INITIAL_RISK",
      excursionReason: "ZERO_INITIAL_RISK"
    };
  }

  // Deduplicate by openTime, sort ascending, strictly bound to entry/exit semantics
  const byTime = new Map<number, DonchianBarInput>();
  for (const c of input.candles) {
    if (
      c.complete === false ||
      !Number.isFinite(c.openTime) ||
      !Number.isFinite(c.high) ||
      !Number.isFinite(c.low) ||
      c.high < c.low ||
      c.low <= 0
    ) {
      continue;
    }
    const afterEntry =
      entryBoundary === "CLOSE" ? c.openTime > input.entryTimeMs : c.openTime >= input.entryTimeMs;
    if (afterEntry && c.openTime <= input.exitTimeMs) {
      byTime.set(c.openTime, c);
    }
  }

  const windowBars = Array.from(byTime.values()).sort((a, b) => a.openTime - b.openTime);
  if (windowBars.length === 0) {
    return {
      reconstructionVersion: "excursion-v2",
      reconstructionStatus: "INSUFFICIENT_CANDLE_DATA",
      mfePrice: null,
      maePrice: null,
      mfeR: null,
      maeR: null,
      mfeStatus: "UNAVAILABLE",
      maeStatus: "UNAVAILABLE",
      mfeLowerBoundR: null,
      mfeUpperBoundR: null,
      maeLowerBoundR: null,
      maeUpperBoundR: null,
      initialRiskPrice: round6(initialRisk),
      sourceCandleCount: 0,
      firstIncludedCandleTime: null,
      lastIncludedCandleTime: null,
      missingCandleCount: 0,
      ambiguityReason: null,
      missingDataReason: "NO_CANDLES_IN_HOLDING_WINDOW",
      excursionReason: "NO_CANDLES_IN_HOLDING_WINDOW"
    };
  }

  const periodMs = TIMEFRAME_PERIOD_MS[input.timeframe];
  const expectedStart = entryBoundary === "CLOSE" ? input.entryTimeMs + periodMs : input.entryTimeMs;
  const expectedCount =
    input.exitTimeMs >= expectedStart
      ? Math.floor((input.exitTimeMs - expectedStart) / periodMs) + 1
      : 0;
  const missingCandleCount = Math.max(0, expectedCount - windowBars.length);

  const priorBars = windowBars.slice(0, -1);
  const exitBar = windowBars[windowBars.length - 1]!;
  const allStats = barExcursions(windowBars, input.direction, input.entryPrice, initialRisk);
  const priorStats = barExcursions(priorBars, input.direction, input.entryPrice, initialRisk);

  const slHitExit =
    input.direction === "LONG"
      ? exitBar.low <= input.initialStopPrice
      : exitBar.high >= input.initialStopPrice;
  const tpHitExit =
    input.targetPrice !== undefined &&
    input.targetPrice !== null &&
    (input.direction === "LONG"
      ? exitBar.high >= input.targetPrice
      : exitBar.low <= input.targetPrice);

  const isAmbiguous = input.exitReason === "AMBIGUOUS_SL" || (slHitExit && tpHitExit);
  const exitIsTime = input.exitReason === "TIME";

  // Default bounds across [priorBars, windowBars]
  let mfeLowerR = priorStats.mfeR;
  let mfeUpperR = allStats.mfeR;
  let maeLowerR = priorStats.maeR;
  let maeUpperR = allStats.maeR;

  let mfeStatus: MetricExcursionStatus = "EXACT";
  let maeStatus: MetricExcursionStatus = "EXACT";
  let mfeR: number | null = allStats.mfeR;
  let maeR: number | null = allStats.maeR;
  let mfePrice: number | null = allStats.mfePrice;
  let maePrice: number | null = allStats.maePrice;
  let status: ReconstructionStatus = "RECONSTRUCTED";
  let ambiguityReason: string | null = null;
  let missingDataReason: string | null = missingCandleCount > 0 ? `MISSING_CANDLES:${missingCandleCount}` : null;
  let excursionReason = "EXACT_CLOSED_CANDLE_HOLDING_WINDOW";

  if (isAmbiguous) {
    status = "INTRABAR_ORDER_AMBIGUOUS";
    mfeStatus = "AMBIGUOUS";
    maeStatus = "AMBIGUOUS";
    mfeR = null;
    maeR = null;
    mfePrice = null;
    maePrice = null;
    ambiguityReason = "BOTH_SL_AND_TP_BREACHED_IN_EXIT_CANDLE";
    excursionReason = "AMBIGUOUS_INTRABAR_SL_TP";
  } else if (entryBoundary === "INTRABAR") {
    status = "PARTIALLY_RECONSTRUCTED";
    mfeStatus = "BOUNDED";
    maeStatus = "BOUNDED";
    mfeR = null;
    maeR = null;
    mfePrice = null;
    maePrice = null;
    excursionReason = "INTRABAR_ENTRY_BOUNDED";
  } else if (!exitIsTime && (input.exitReason === "SL" || input.exitReason === "TP")) {
    // Intrabar exit on exitBar: post-exit wicks inside exitBar cannot be treated as exact!
    if (input.exitReason === "SL") {
      // Trade definitely reached at least 1.0R MAE (at initialStopPrice), bounded above by allStats.maeR
      maeLowerR = round4(Math.max(priorStats.maeR, 1.0));
      maeUpperR = round4(Math.max(maeLowerR, allStats.maeR));
      // MFE on SL exit: at least priorStats.mfeR, at most allStats.mfeR
      mfeStatus = "BOUNDED";
      maeStatus = "BOUNDED";
      mfeR = null;
      maeR = null;
      mfePrice = null;
      maePrice = null;
      status = "PARTIALLY_RECONSTRUCTED";
      excursionReason = "SL_EXIT_CANDLE_POST_EXIT_WICK_EXCLUDED_AS_EXACT";
    } else if (input.exitReason === "TP" && input.targetPrice !== undefined && input.targetPrice !== null) {
      const targetR = round4(Math.abs(input.targetPrice - input.entryPrice) / initialRisk);
      mfeLowerR = round4(Math.max(priorStats.mfeR, targetR));
      mfeUpperR = round4(Math.max(mfeLowerR, allStats.mfeR));
      mfeStatus = "BOUNDED";
      maeStatus = "BOUNDED";
      mfeR = null;
      maeR = null;
      mfePrice = null;
      maePrice = null;
      status = "PARTIALLY_RECONSTRUCTED";
      excursionReason = "TP_EXIT_CANDLE_POST_EXIT_WICK_EXCLUDED_AS_EXACT";
    }
  } else if (missingCandleCount > 0) {
    status = "PARTIALLY_RECONSTRUCTED";
    mfeStatus = "BOUNDED";
    maeStatus = "BOUNDED";
    mfeR = null;
    maeR = null;
    mfePrice = null;
    maePrice = null;
    excursionReason = "MISSING_CANDLES_IN_HOLDING_WINDOW";
  }

  return {
    reconstructionVersion: "excursion-v2",
    reconstructionStatus: status,
    mfePrice,
    maePrice,
    mfeR,
    maeR,
    mfeStatus,
    maeStatus,
    mfeLowerBoundR: mfeLowerR,
    mfeUpperBoundR: mfeUpperR,
    maeLowerBoundR: maeLowerR,
    maeUpperBoundR: maeUpperR,
    initialRiskPrice: round6(initialRisk),
    sourceCandleCount: windowBars.length,
    firstIncludedCandleTime: new Date(windowBars[0]!.openTime).toISOString(),
    lastIncludedCandleTime: new Date(exitBar.openTime).toISOString(),
    missingCandleCount,
    ambiguityReason,
    missingDataReason,
    excursionReason
  };
}

/**
 * Reconstructs causal market regime at exitTimeMs using ONLY candles closed <= exitTimeMs.
 */
export function reconstructCausalExitRegime(input: {
  symbol: string;
  timeframe: MarketTimeframe;
  exitTimeMs: number;
  candles: readonly DonchianBarInput[];
}): ExitRegimeReconstructionResult {
  if (!Number.isFinite(input.exitTimeMs)) {
    return {
      exitRegime: null,
      exitRegimeTimestamp: null,
      exitRegimeEngineVersion: "regime-intelligence-v1",
      exitRegimeStatus: "UNAVAILABLE",
      exitRegimeReason: "INVALID_EXIT_TIMESTAMP"
    };
  }

  const periodMs = TIMEFRAME_PERIOD_MS[input.timeframe];
  const closedAtExit = input.candles.filter((c) => {
    const closeMs = c.closeTime ?? c.openTime + periodMs - 1;
    return c.complete !== false && closeMs <= input.exitTimeMs;
  });
  const bars = donchianSanitizeOrEmpty(input.symbol, closedAtExit);

  if (bars.length < 60) {
    return {
      exitRegime: null,
      exitRegimeTimestamp: bars.length > 0 ? new Date(bars[bars.length - 1]!.openTime).toISOString() : null,
      exitRegimeEngineVersion: "regime-intelligence-v1",
      exitRegimeStatus: "INSUFFICIENT_CANDLE_DATA",
      exitRegimeReason: `INSUFFICIENT_CLOSED_CANDLES:${bars.length}<60`
    };
  }

  const regimes = classifyMarketRegimes({
    symbol: input.symbol,
    timeframe: input.timeframe,
    bars
  });
  const lastBar = bars[bars.length - 1]!;
  return {
    exitRegime: regimes.latestRegime,
    exitRegimeTimestamp: new Date(lastBar.openTime).toISOString(),
    exitRegimeEngineVersion: "regime-intelligence-v1",
    exitRegimeStatus: regimes.latestRegime === "UNCLASSIFIED" ? "INSUFFICIENT_CANDLE_DATA" : "RECONSTRUCTED",
    exitRegimeReason:
      regimes.latestRegime === "UNCLASSIFIED"
        ? "REGIME_UNCLASSIFIED"
        : `CAUSAL_CLOSED_CANDLES:${bars.length}`
  };
}
