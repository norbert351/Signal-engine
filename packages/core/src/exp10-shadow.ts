import {
  DONCHIAN_SWING_CONFIG_HASH,
  DONCHIAN_SWING_PARAMS,
  DONCHIAN_SWING_STRATEGY_ID,
  DONCHIAN_SWING_VERSION,
  computeDonchianCostR,
  donchianAdxSeries,
  donchianAtrSeries,
  donchianEmaSeries,
  sanitizeDonchianCandles,
  type DonchianBarInput,
  type DonchianExitReason
} from "./donchian-swing.js";
import type { Direction } from "./index.js";
import { deterministicHexHash } from "./news-intelligence.js";

export const EXP10_FORWARD_EXPERIMENT_ID = "EXP-10-SWING-1D-DONCHIAN-SHADOW-V1" as const;
export const EXP10_STRATEGY_REFERENCE = "NX-SWING-1D-DONCHIAN-TREND-V1:1.0.0:1d_DONCHIAN20" as const;
export const EXP10_FROZEN_CONFIG_HASH = DONCHIAN_SWING_CONFIG_HASH;
export const EXP10_PROSPECTIVE_EXECUTION_MODEL = "PROSPECTIVE_LIVE_PRICE_AT_EVAL" as const;

export const EXP10_FROZEN_SPEC = {
  experimentId: EXP10_FORWARD_EXPERIMENT_ID,
  strategyId: DONCHIAN_SWING_STRATEGY_ID,
  strategyVersion: DONCHIAN_SWING_VERSION,
  configurationHash: EXP10_FROZEN_CONFIG_HASH,
  timeframe: "1d" as const,
  prospectiveExecutionModel: EXP10_PROSPECTIVE_EXECUTION_MODEL,
  params: DONCHIAN_SWING_PARAMS,
  maxDailyStaleMs: 36 * 3_600_000,
  maxLivePriceStaleMs: 15 * 60_000,
  partialOutageFailureThreshold: 4,
  observationTargets: {
    minimumDays: 90,
    minimumClosedTrades: 25,
    minimumIndependentClusters: 20,
    pauseDrawdownPct: 15.0,
    pauseConsecutiveLosses: 6,
    terminateAfter25TradesExpectancyBelowR: -0.1
  }
} as const;

export type Exp10LifecycleState =
  | "PREPARED"
  | "OWNER_APPROVED"
  | "REGISTERED"
  | "RUNNING"
  | "PAUSED"
  | "COMPLETED"
  | "TERMINATED"
  | "FAILED";

export type Exp10DowntimeWindow = {
  pausedAtMs: number;
  resumedAtMs: number;
  durationMs: number;
};

const ALLOWED_TRANSITIONS: Record<Exp10LifecycleState, readonly Exp10LifecycleState[]> = {
  PREPARED: ["OWNER_APPROVED", "FAILED"],
  OWNER_APPROVED: ["REGISTERED", "FAILED"],
  REGISTERED: ["RUNNING", "TERMINATED", "FAILED"],
  RUNNING: ["PAUSED", "COMPLETED", "TERMINATED", "FAILED"],
  PAUSED: ["RUNNING", "TERMINATED", "FAILED"],
  COMPLETED: [],
  TERMINATED: [],
  FAILED: []
};

export function canTransitionExp10State(
  from: Exp10LifecycleState,
  to: Exp10LifecycleState,
  opts: { ownerApproved?: boolean } = {}
): { allowed: boolean; reason?: string } {
  if (!ALLOWED_TRANSITIONS[from].includes(to)) {
    return { allowed: false, reason: `Illegal EXP-10 transition: ${from} -> ${to}` };
  }
  if (to === "RUNNING" && from !== "PAUSED" && !opts.ownerApproved) {
    return { allowed: false, reason: "Transition to RUNNING requires explicit ownerApproved=true" };
  }
  return { allowed: true };
}

export function computeResumeMetadata(input: {
  startedAtMs: number;
  pausedAtMs: number | null;
  resumedAtMs: number;
  priorDowntimeWindows?: readonly Exp10DowntimeWindow[];
}): {
  startedAtMs: number;
  pausedAtMs: null;
  downtimeWindows: Exp10DowntimeWindow[];
} {
  const windows = [...(input.priorDowntimeWindows ?? [])];
  if (input.pausedAtMs !== null && input.resumedAtMs >= input.pausedAtMs) {
    windows.push({
      pausedAtMs: input.pausedAtMs,
      resumedAtMs: input.resumedAtMs,
      durationMs: input.resumedAtMs - input.pausedAtMs
    });
  }
  return {
    startedAtMs: input.startedAtMs,
    pausedAtMs: null,
    downtimeWindows: windows
  };
}

export function assertExp10ConfigHash(configurationHash: string): void {
  if (configurationHash !== EXP10_FROZEN_CONFIG_HASH) {
    throw new Error(
      `EXP-10 configuration hash mismatch: expected ${EXP10_FROZEN_CONFIG_HASH}, got ${configurationHash}`
    );
  }
}

export type Exp10CandidateSignal = {
  signalKey: string;
  symbol: string;
  timeframe: "1d";
  direction: Direction;
  configurationHash: string;
  candleOpenTime: number;
  candleCloseTime: number;
  evaluationTime: number;
  entryTime: number;
  entryPrice: number;
  livePriceTimestampMs: number;
  livePriceSource: string;
  referenceNextBarOpen: number | null;
  entrySlippageVsOpenBps: number | null;
  stopLossPrice: number;
  targetPrice: number;
  stopDistancePct: number;
  positionNotionalPct: number;
  riskPct: number;
  donchianHigh: number;
  donchianLow: number;
  emaFast: number;
  emaSlow: number;
  atr14: number;
  adx14: number;
  prospectiveExecutionModel: typeof EXP10_PROSPECTIVE_EXECUTION_MODEL;
};

export type Exp10DailyEvalResult = {
  symbol: string;
  dataQualityState: "HEALTHY" | "STALE" | "INSUFFICIENT" | "INVALID";
  signal: Exp10CandidateSignal | null;
  skipReason: string | null;
  rejectedCount: number;
};

/**
 * Evaluate EXP-10 prospectively on the latest closed 1d candle.
 * Uses livePriceAtEval captured at evalTimeMs as the hypothetical entry price
 * (never retrospectively filling at the prior 00:00 UTC open).
 */
export function evaluateExp10OnDailyClose(input: {
  symbol: string;
  candles1d: readonly DonchianBarInput[];
  livePriceAtEval: number;
  livePriceTimestampMs: number;
  livePriceSource?: string;
  referenceNextBarOpen?: number | null;
  configurationHash: string;
  experimentStartedAtMs: number;
  evalTimeMs: number;
}): Exp10DailyEvalResult {
  assertExp10ConfigHash(input.configurationHash);

  if (!Number.isFinite(input.livePriceAtEval) || input.livePriceAtEval <= 0) {
    return { symbol: input.symbol, dataQualityState: "INVALID", signal: null, skipReason: "INVALID_LIVE_PRICE", rejectedCount: 0 };
  }
  if (!Number.isFinite(input.livePriceTimestampMs)) {
    return { symbol: input.symbol, dataQualityState: "INVALID", signal: null, skipReason: "INVALID_LIVE_PRICE_TIMESTAMP", rejectedCount: 0 };
  }
  if (input.livePriceTimestampMs > input.evalTimeMs) {
    return { symbol: input.symbol, dataQualityState: "INVALID", signal: null, skipReason: "FUTURE_LIVE_PRICE", rejectedCount: 0 };
  }
  if (input.evalTimeMs - input.livePriceTimestampMs > EXP10_FROZEN_SPEC.maxLivePriceStaleMs) {
    return { symbol: input.symbol, dataQualityState: "STALE", signal: null, skipReason: "STALE_LIVE_PRICE", rejectedCount: 0 };
  }

  const closedOnly = input.candles1d.filter((c) => {
    const closeMs = c.closeTime ?? c.openTime + 86_400_000 - 1;
    return c.complete !== false && closeMs <= input.evalTimeMs;
  });
  const { bars, rejections } = sanitizeDonchianCandles(input.symbol, closedOnly);

  if (bars.length < DONCHIAN_SWING_PARAMS.minBarsRequired) {
    return {
      symbol: input.symbol,
      dataQualityState: "INSUFFICIENT",
      signal: null,
      skipReason: "INSUFFICIENT_CANDLES",
      rejectedCount: rejections.length
    };
  }

  const latest = bars[bars.length - 1]!;
  const latestCloseMs = latest.openTime + 86_400_000 - 1;
  if (input.evalTimeMs - latestCloseMs > EXP10_FROZEN_SPEC.maxDailyStaleMs) {
    return {
      symbol: input.symbol,
      dataQualityState: "STALE",
      signal: null,
      skipReason: "STALE_DAILY_CANDLE",
      rejectedCount: rejections.length
    };
  }

  if (latest.openTime < input.experimentStartedAtMs) {
    return {
      symbol: input.symbol,
      dataQualityState: "HEALTHY",
      signal: null,
      skipReason: "NO_PROSPECTIVE_CANDLE_AFTER_START",
      rejectedCount: rejections.length
    };
  }

  const closes = bars.map((b) => b.close);
  const ema20 = donchianEmaSeries(closes, DONCHIAN_SWING_PARAMS.emaFastPeriod);
  const ema50 = donchianEmaSeries(closes, DONCHIAN_SWING_PARAMS.emaSlowPeriod);
  const atr14 = donchianAtrSeries(bars, DONCHIAN_SWING_PARAMS.atrPeriod);
  const adx14 = donchianAdxSeries(bars, DONCHIAN_SWING_PARAMS.adxPeriod);

  const i = bars.length - 1;
  const a = atr14[i]!;
  const adxVal = adx14[i]!;
  if (a <= 0 || adxVal < DONCHIAN_SWING_PARAMS.adxMin) {
    return {
      symbol: input.symbol,
      dataQualityState: "HEALTHY",
      signal: null,
      skipReason: "ADX_BELOW_THRESHOLD",
      rejectedCount: rejections.length
    };
  }

  let donHi = -Infinity;
  let donLo = Infinity;
  for (let k = i - DONCHIAN_SWING_PARAMS.donchianPeriod; k < i; k++) {
    if (bars[k]!.high > donHi) donHi = bars[k]!.high;
    if (bars[k]!.low < donLo) donLo = bars[k]!.low;
  }

  let direction: Direction | null = null;
  if (ema20[i]! > ema50[i]! && latest.close > donHi) {
    direction = "LONG";
  } else if (ema20[i]! < ema50[i]! && latest.close < donLo) {
    direction = "SHORT";
  }
  if (direction === null) {
    return {
      symbol: input.symbol,
      dataQualityState: "HEALTHY",
      signal: null,
      skipReason: "NO_BREAKOUT_SETUP",
      rejectedCount: rejections.length
    };
  }

  const entryPrice = input.livePriceAtEval;
  const rawSlFromSignal =
    direction === "LONG"
      ? latest.close - DONCHIAN_SWING_PARAMS.atrStopMultiple * a
      : latest.close + DONCHIAN_SWING_PARAMS.atrStopMultiple * a;
  const floorDist = entryPrice * DONCHIAN_SWING_PARAMS.minStopDistancePct;
  const rawDist = direction === "LONG" ? entryPrice - rawSlFromSignal : rawSlFromSignal - entryPrice;

  if (rawDist <= 0) {
    return {
      symbol: input.symbol,
      dataQualityState: "HEALTHY",
      signal: null,
      skipReason: "STOP_ALREADY_BREACHED_AT_EVAL",
      rejectedCount: rejections.length
    };
  }

  const dist = Math.max(rawDist, floorDist);
  const stopLossPrice = direction === "LONG" ? entryPrice - dist : entryPrice + dist;
  const targetPrice =
    direction === "LONG"
      ? entryPrice + dist * DONCHIAN_SWING_PARAMS.rrTarget
      : entryPrice - dist * DONCHIAN_SWING_PARAMS.rrTarget;
  const stopDistancePct = dist / entryPrice;

  if (stopDistancePct > DONCHIAN_SWING_PARAMS.maxStopDistancePct) {
    return {
      symbol: input.symbol,
      dataQualityState: "HEALTHY",
      signal: null,
      skipReason: "STOP_OUT_OF_BOUNDS",
      rejectedCount: rejections.length
    };
  }

  const refOpen =
    input.referenceNextBarOpen !== undefined && input.referenceNextBarOpen !== null && input.referenceNextBarOpen > 0
      ? input.referenceNextBarOpen
      : null;
  const slipBps =
    refOpen !== null
      ? Number((((direction === "LONG" ? entryPrice - refOpen : refOpen - entryPrice) / refOpen) * 10_000).toFixed(4))
      : null;

  const signalKey = `fwd_${deterministicHexHash(
    `${EXP10_FORWARD_EXPERIMENT_ID}|${input.configurationHash}|${input.symbol}|1d|${latestCloseMs}|${direction}`
  ).slice(0, 32)}`;

  return {
    symbol: input.symbol,
    dataQualityState: "HEALTHY",
    skipReason: null,
    rejectedCount: rejections.length,
    signal: {
      signalKey,
      symbol: input.symbol,
      timeframe: "1d",
      direction,
      configurationHash: input.configurationHash,
      candleOpenTime: latest.openTime,
      candleCloseTime: latestCloseMs,
      evaluationTime: input.evalTimeMs,
      entryTime: input.evalTimeMs,
      entryPrice: Number(entryPrice.toFixed(8)),
      livePriceTimestampMs: input.livePriceTimestampMs,
      livePriceSource: input.livePriceSource ?? "binance_usdm_ticker_price",
      referenceNextBarOpen: refOpen,
      entrySlippageVsOpenBps: slipBps,
      stopLossPrice: Number(stopLossPrice.toFixed(8)),
      targetPrice: Number(targetPrice.toFixed(8)),
      stopDistancePct,
      positionNotionalPct: DONCHIAN_SWING_PARAMS.baseRiskPerTradePct / stopDistancePct,
      riskPct: DONCHIAN_SWING_PARAMS.baseRiskPerTradePct,
      donchianHigh: donHi,
      donchianLow: donLo,
      emaFast: ema20[i]!,
      emaSlow: ema50[i]!,
      atr14: a,
      adx14: adxVal,
      prospectiveExecutionModel: EXP10_PROSPECTIVE_EXECUTION_MODEL
    }
  };
}

export type Exp10OpenPositionRef = {
  symbol: string;
  direction: Direction;
};

export type Exp10RejectedCandidate = {
  signal: Exp10CandidateSignal;
  rejectionReason: "SYMBOL_ALREADY_OPEN" | "PORTFOLIO_MAX_OPEN" | "PORTFOLIO_MAX_SAME_DIR";
};

export function allocateExp10SignalsWithPortfolioCaps(
  candidates: readonly Exp10CandidateSignal[],
  currentlyOpen: readonly Exp10OpenPositionRef[]
): {
  accepted: Exp10CandidateSignal[];
  rejected: Exp10RejectedCandidate[];
} {
  const ordered = [...candidates].sort((a, b) =>
    a.entryTime !== b.entryTime ? a.entryTime - b.entryTime : a.symbol.localeCompare(b.symbol)
  );
  const active: Exp10OpenPositionRef[] = [...currentlyOpen];
  const accepted: Exp10CandidateSignal[] = [];
  const rejected: Exp10RejectedCandidate[] = [];

  for (const cand of ordered) {
    if (active.some((a) => a.symbol === cand.symbol)) {
      rejected.push({ signal: cand, rejectionReason: "SYMBOL_ALREADY_OPEN" });
      continue;
    }
    if (active.length >= DONCHIAN_SWING_PARAMS.maxOpenPositions) {
      rejected.push({ signal: cand, rejectionReason: "PORTFOLIO_MAX_OPEN" });
      continue;
    }
    const sameDir = active.filter((a) => a.direction === cand.direction).length;
    if (sameDir >= DONCHIAN_SWING_PARAMS.maxSameDirectionPositions) {
      rejected.push({ signal: cand, rejectionReason: "PORTFOLIO_MAX_SAME_DIR" });
      continue;
    }
    accepted.push(cand);
    active.push({ symbol: cand.symbol, direction: cand.direction });
  }

  return { accepted, rejected };
}

export type Exp10DualCostOutcome = {
  resolved: boolean;
  exitReason: DonchianExitReason | null;
  exitTime: number | null;
  exitPrice: number | null;
  holdBars: number;
  grossR: number | null;
  fundingBps: number | null;
  costR20bps: number | null;
  netR20bps: number | null;
  costR30bps: number | null;
  netR30bps: number | null;
};

/**
 * Resolve an accepted EXP-10 hypothetical position across closed daily bars after signal candle.
 * Same-bar SL+TP collision resolves conservatively as AMBIGUOUS_SL (-1.0R).
 */
export function resolveExp10OutcomeDualCost(input: {
  direction: Direction;
  entryPrice: number;
  stopLossPrice: number;
  targetPrice: number;
  stopDistancePct: number;
  signalCandleOpenTime: number;
  subsequentClosedCandles1d: readonly DonchianBarInput[];
}): Exp10DualCostOutcome {
  const { bars } = sanitizeDonchianCandles("OUTCOME", input.subsequentClosedCandles1d);
  const futureBars = bars.filter((b) => b.openTime > input.signalCandleOpenTime);
  const dist = Math.abs(input.entryPrice - input.stopLossPrice);
  if (futureBars.length === 0 || dist <= 0) {
    return {
      resolved: false,
      exitReason: null,
      exitTime: null,
      exitPrice: null,
      holdBars: 0,
      grossR: null,
      fundingBps: null,
      costR20bps: null,
      netR20bps: null,
      costR30bps: null,
      netR30bps: null
    };
  }

  const maxIdx = Math.min(futureBars.length - 1, DONCHIAN_SWING_PARAMS.maxHoldBars - 1);
  let exitReason: DonchianExitReason | null = null;
  let exitTime: number | null = null;
  let exitPrice: number | null = null;
  let holdBars = 0;
  let grossR = 0;

  for (let k = 0; k <= maxIdx; k++) {
    const bk = futureBars[k]!;
    const hitSl = input.direction === "LONG" ? bk.low <= input.stopLossPrice : bk.high >= input.stopLossPrice;
    const hitTp = input.direction === "LONG" ? bk.high >= input.targetPrice : bk.low <= input.targetPrice;

    if (hitSl && hitTp) {
      exitReason = "AMBIGUOUS_SL";
      exitTime = bk.openTime + 86_400_000 - 1;
      exitPrice = input.stopLossPrice;
      holdBars = k + 1;
      grossR = -1.0;
      break;
    }
    if (hitSl) {
      exitReason = "SL";
      exitTime = bk.openTime + 86_400_000 - 1;
      exitPrice = input.stopLossPrice;
      holdBars = k + 1;
      grossR = -1.0;
      break;
    }
    if (hitTp) {
      exitReason = "TP";
      exitTime = bk.openTime + 86_400_000 - 1;
      exitPrice = input.targetPrice;
      holdBars = k + 1;
      grossR = DONCHIAN_SWING_PARAMS.rrTarget;
      break;
    }
  }

  if (exitReason === null) {
    if (futureBars.length < DONCHIAN_SWING_PARAMS.maxHoldBars) {
      return {
        resolved: false,
        exitReason: null,
        exitTime: null,
        exitPrice: null,
        holdBars: futureBars.length,
        grossR: null,
        fundingBps: null,
        costR20bps: null,
        netR20bps: null,
        costR30bps: null,
        netR30bps: null
      };
    }
    const lastBar = futureBars[DONCHIAN_SWING_PARAMS.maxHoldBars - 1]!;
    exitReason = "TIME";
    exitTime = lastBar.openTime + 86_400_000 - 1;
    exitPrice = lastBar.close;
    holdBars = DONCHIAN_SWING_PARAMS.maxHoldBars;
    const pnl = input.direction === "LONG" ? exitPrice - input.entryPrice : input.entryPrice - exitPrice;
    grossR = pnl / dist;
  }

  const holdHours = Math.max(24, holdBars * 24);
  const fundingBps = DONCHIAN_SWING_PARAMS.fundingBpsPer8h * (holdHours / 8.0);
  const costR20bps = computeDonchianCostR(input.stopDistancePct, holdBars, DONCHIAN_SWING_PARAMS.primaryCostBps, DONCHIAN_SWING_PARAMS.fundingBpsPer8h);
  const costR30bps = computeDonchianCostR(input.stopDistancePct, holdBars, DONCHIAN_SWING_PARAMS.stressCostBps, DONCHIAN_SWING_PARAMS.fundingBpsPer8h);

  return {
    resolved: true,
    exitReason,
    exitTime,
    exitPrice,
    holdBars,
    grossR,
    fundingBps,
    costR20bps,
    netR20bps: grossR - costR20bps,
    costR30bps,
    netR30bps: grossR - costR30bps
  };
}
