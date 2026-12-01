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

export type ExcursionReconstructionResult = {
  reconstructionVersion: "excursion-v1";
  reconstructionStatus: ReconstructionStatus;
  mfePrice: number | null;
  maePrice: number | null;
  mfeR: number | null;
  maeR: number | null;
  initialRiskPrice: number | null;
  sourceCandleCount: number;
  firstIncludedCandleTime: string | null;
  lastIncludedCandleTime: string | null;
  missingCandleCount: number;
  ambiguityReason: string | null;
  missingDataReason: string | null;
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

/**
 * Reconstructs MFE and MAE strictly from historical candles within [entryTimeMs, exitTimeMs].
 * Never includes pre-entry or post-exit candles; normalizes R using original initial risk.
 */
export function reconstructTradeExcursion(input: {
  direction: "LONG" | "SHORT";
  entryPrice: number;
  initialStopPrice: number;
  targetPrice?: number | null;
  entryTimeMs: number;
  exitTimeMs: number;
  exitReason?: string | null;
  timeframe: MarketTimeframe;
  candles: readonly DonchianBarInput[];
}): ExcursionReconstructionResult {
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
      reconstructionVersion: "excursion-v1",
      reconstructionStatus: "INVALID_TRADE_LIFECYCLE",
      mfePrice: null,
      maePrice: null,
      mfeR: null,
      maeR: null,
      initialRiskPrice: null,
      sourceCandleCount: 0,
      firstIncludedCandleTime: null,
      lastIncludedCandleTime: null,
      missingCandleCount: 0,
      ambiguityReason: null,
      missingDataReason: "INVALID_ENTRY_STOP_OR_TIMESTAMPS"
    };
  }

  const initialRisk = Math.abs(input.entryPrice - input.initialStopPrice);
  if (initialRisk <= 1e-12) {
    return {
      reconstructionVersion: "excursion-v1",
      reconstructionStatus: "INVALID_TRADE_LIFECYCLE",
      mfePrice: null,
      maePrice: null,
      mfeR: null,
      maeR: null,
      initialRiskPrice: 0,
      sourceCandleCount: 0,
      firstIncludedCandleTime: null,
      lastIncludedCandleTime: null,
      missingCandleCount: 0,
      ambiguityReason: null,
      missingDataReason: "ZERO_INITIAL_RISK"
    };
  }

  // Deduplicate by openTime, sort ascending, strictly bound to [entryTimeMs, exitTimeMs]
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
    if (c.openTime >= input.entryTimeMs && c.openTime <= input.exitTimeMs) {
      byTime.set(c.openTime, c);
    }
  }

  const windowBars = Array.from(byTime.values()).sort((a, b) => a.openTime - b.openTime);
  if (windowBars.length === 0) {
    return {
      reconstructionVersion: "excursion-v1",
      reconstructionStatus: "INSUFFICIENT_CANDLE_DATA",
      mfePrice: null,
      maePrice: null,
      mfeR: null,
      maeR: null,
      initialRiskPrice: round6(initialRisk),
      sourceCandleCount: 0,
      firstIncludedCandleTime: null,
      lastIncludedCandleTime: null,
      missingCandleCount: 0,
      ambiguityReason: null,
      missingDataReason: "NO_CANDLES_IN_HOLDING_WINDOW"
    };
  }

  const periodMs = TIMEFRAME_PERIOD_MS[input.timeframe];
  const expectedCount = Math.floor((input.exitTimeMs - input.entryTimeMs) / periodMs) + 1;
  const missingCandleCount = Math.max(0, expectedCount - windowBars.length);

  let maxHigh = -Infinity;
  let minLow = Infinity;
  for (const b of windowBars) {
    if (b.high > maxHigh) maxHigh = b.high;
    if (b.low < minLow) minLow = b.low;
  }

  const mfePrice =
    input.direction === "LONG"
      ? Math.max(0, maxHigh - input.entryPrice)
      : Math.max(0, input.entryPrice - minLow);
  const maePrice =
    input.direction === "LONG"
      ? Math.max(0, input.entryPrice - minLow)
      : Math.max(0, maxHigh - input.entryPrice);

  // Check intrabar ambiguity on the exit candle
  const exitBar = windowBars[windowBars.length - 1]!;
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

  let status: ReconstructionStatus = "RECONSTRUCTED";
  let ambiguityReason: string | null = null;
  let missingDataReason: string | null = null;

  if (isAmbiguous) {
    status = "INTRABAR_ORDER_AMBIGUOUS";
    ambiguityReason = "BOTH_SL_AND_TP_BREACHED_IN_EXIT_CANDLE";
  } else if (missingCandleCount > 0) {
    status = "PARTIALLY_RECONSTRUCTED";
    missingDataReason = `MISSING_CANDLES:${missingCandleCount}`;
  }

  return {
    reconstructionVersion: "excursion-v1",
    reconstructionStatus: status,
    mfePrice: round6(mfePrice),
    maePrice: round6(maePrice),
    mfeR: round4(mfePrice / initialRisk),
    maeR: round4(maePrice / initialRisk),
    initialRiskPrice: round6(initialRisk),
    sourceCandleCount: windowBars.length,
    firstIncludedCandleTime: new Date(windowBars[0]!.openTime).toISOString(),
    lastIncludedCandleTime: new Date(exitBar.openTime).toISOString(),
    missingCandleCount,
    ambiguityReason,
    missingDataReason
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
