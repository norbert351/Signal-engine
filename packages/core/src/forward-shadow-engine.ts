import { COST_MODELS } from "./cost-model.js";
import { assignCausalShockClusters, computeCausalShockFeatures, type CausalShockEventInput } from "./crash-cluster.js";
import {
  FOUR_HOUR_MS,
  ONE_DAY_MS,
  buildCausalTimeframeCandles,
  evaluateCanonicalHtfA2Bfg
} from "./htf-alpha-engine.js";
import type { Candle } from "./index.js";
import { atr } from "./indicators.js";
import { deterministicHexHash } from "./news-intelligence.js";
import { detectMarketRegimeV2 } from "./regime-engine-v2.js";
import { detectCausalRegimeTransitions } from "./regime-transition.js";
import { simulateTradeOutcome } from "./trade-outcome.js";

export const EXP08_FORWARD_EXPERIMENT_ID = "EXP-08-FORWARD-SHADOW-V1" as const;
export const EXP08_STRATEGY_REFERENCE = "MB-VOLATILITY-01:1h_LONG:EXP-08-COMBINED" as const;
export const EXP08_FROZEN_CONFIG_HASH = "b62f70677f206c08" as const;

export const EXP08_FROZEN_SPEC = {
  timeframe: "1h",
  direction: "LONG" as const,
  trMult: 2.2,
  extAtr: 3.0,
  volZMin: 2.0,
  atrPeriod: 14,
  volZWindow: 20,
  atrStopBuffer: 0.5,
  rrTarget: 1.8,
  maxHoldBars: 24,
  baseRiskPerTradePct: 1.0,
  maxConcurrentPositions: 5,
  onePerSymbol: true,
  maxPerCluster: 2,
  clusterRiskBudgetR: 1.5,
  baselineAtrPct: 1.0816,
  minVolScale: 0.35,
  maxVolScale: 1.0,
  costModel: "cost-v2-20bps"
} as const;

export const EXP09_FORWARD_EXPERIMENT_ID = "EXP-09-HTF-A2-BFG-SHADOW-V1" as const;
export const EXP09_STRATEGY_REFERENCE = "HTF-A2-TREND-PULLBACK-SHORT:4h_SHORT:BFG_SL_MIN15_R6" as const;
export const EXP09_FROZEN_SPEC = {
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
export const EXP09_FROZEN_CONFIG_HASH = deterministicHexHash(
  JSON.stringify(EXP09_FROZEN_SPEC)
).slice(0, 16);

export type ForwardDataQualityState = "HEALTHY" | "PARTIAL" | "STALE" | "INVALID" | "UNAVAILABLE" | "RECOVERING";

export type ForwardExperimentState =
  | "DRAFT"
  | "BASELINE_VERIFIED"
  | "READY"
  | "RUNNING"
  | "PAUSED"
  | "DEGRADED"
  | "COMPLETED"
  | "FAILED"
  | "CANCELLED";

export type ForwardDataAudit = {
  state: ForwardDataQualityState;
  reasons: string[];
  validCandles: Candle[];
  duplicatesRemoved: number;
  incompleteRejected: number;
  futureRejected: number;
};

export function validateForwardCandles(input: {
  symbol: string;
  candles: Candle[];
  nowMs: number;
  experimentStartedAtMs: number;
  expectedBarMs?: number;
  maxStaleMs?: number;
}): ForwardDataAudit {
  if (input.symbol.toUpperCase() === "TONUSDT") {
    return {
      state: "UNAVAILABLE",
      reasons: ["TONUSDT_DISABLED"],
      validCandles: [],
      duplicatesRemoved: 0,
      incompleteRejected: 0,
      futureRejected: 0
    };
  }

  const expectedBarMs = input.expectedBarMs ?? 3_600_000;
  const maxStaleMs = input.maxStaleMs ?? 2 * expectedBarMs;
  const reasons: string[] = [];
  let incompleteRejected = 0;
  let futureRejected = 0;
  let duplicatesRemoved = 0;

  const sorted = [...input.candles].sort((a, b) => a.openTime - b.openTime);
  const seenOpen = new Set<number>();
  const validCandles: Candle[] = [];

  for (const c of sorted) {
    if (!c.complete) {
      incompleteRejected += 1;
      continue;
    }
    if (c.closeTime > input.nowMs) {
      futureRejected += 1;
      continue;
    }
    if (
      !Number.isFinite(c.open) ||
      !Number.isFinite(c.high) ||
      !Number.isFinite(c.low) ||
      !Number.isFinite(c.close) ||
      c.volume === undefined ||
      !Number.isFinite(c.volume) ||
      c.open <= 0 ||
      c.high < c.low ||
      c.close <= 0 ||
      c.volume < 0
    ) {
      reasons.push(`INVALID_OHLCV_${c.openTime}`);
      continue;
    }
    if (seenOpen.has(c.openTime)) {
      duplicatesRemoved += 1;
      continue;
    }
    seenOpen.add(c.openTime);
    validCandles.push(c);
  }

  if (validCandles.length < 30) {
    reasons.push("INSUFFICIENT_HISTORY");
    return {
      state: "UNAVAILABLE",
      reasons,
      validCandles,
      duplicatesRemoved,
      incompleteRejected,
      futureRejected
    };
  }

  const latest = validCandles.at(-1)!;
  if (latest.closeTime <= input.experimentStartedAtMs) {
    reasons.push("NO_FORWARD_BARS_AFTER_EXPERIMENT_START");
    return {
      state: "STALE",
      reasons,
      validCandles,
      duplicatesRemoved,
      incompleteRejected,
      futureRejected
    };
  }

  if (input.nowMs - latest.closeTime > maxStaleMs) {
    reasons.push("STALE_MARKET_DATA");
    return {
      state: "STALE",
      reasons,
      validCandles,
      duplicatesRemoved,
      incompleteRejected,
      futureRejected
    };
  }

  let gaps = 0;
  for (let i = Math.max(1, validCandles.length - 24); i < validCandles.length; i++) {
    if (validCandles[i]!.openTime - validCandles[i - 1]!.openTime > expectedBarMs * 1.5) {
      gaps += 1;
    }
  }
  if (gaps > 0) reasons.push(`MISSING_BAR_GAPS_${gaps}`);

  return {
    state: gaps > 0 ? "PARTIAL" : "HEALTHY",
    reasons,
    validCandles,
    duplicatesRemoved,
    incompleteRejected,
    futureRejected
  };
}

export type ForwardSignalEvaluation = {
  signalKey: string;
  eventKey: string;
  symbol: string;
  timeframe: string;
  direction: "LONG" | "SHORT";
  configurationHash: string;
  evaluationTimestamp: number;
  candleOpenTimestamp: number;
  candleCloseTimestamp: number;
  entryPrice: number;
  stopLossPrice: number;
  targetPrice: number;
  entryAtrPct: number;
  regimeSnapshotId: string;
  transitionId: string | null;
  shockFeatures: CausalShockEventInput;
};

/**
 * Frozen causal MB-VOLATILITY-01:1h_LONG detector on the latest finalized forward candle.
 * Enforces strict configHash parity and forward-only timestamp >= experimentStartedAtMs.
 */
export function evaluateFrozenExp08OnLatestBar(input: {
  symbol: string;
  candles: Candle[];
  btcCandles?: Candle[];
  configurationHash: string;
  experimentStartedAtMs: number;
  nowMs: number;
}): {
  audit: ForwardDataAudit;
  signal: ForwardSignalEvaluation | null;
  skipReason: string | null;
} {
  if (input.configurationHash !== EXP08_FROZEN_CONFIG_HASH) {
    return {
      audit: {
        state: "INVALID",
        reasons: ["CONFIG_HASH_MISMATCH"],
        validCandles: [],
        duplicatesRemoved: 0,
        incompleteRejected: 0,
        futureRejected: 0
      },
      signal: null,
      skipReason: "CONFIG_HASH_MISMATCH"
    };
  }

  const audit = validateForwardCandles({
    symbol: input.symbol,
    candles: input.candles,
    nowMs: input.nowMs,
    experimentStartedAtMs: input.experimentStartedAtMs
  });
  if (audit.state === "UNAVAILABLE" || audit.state === "STALE" || audit.state === "INVALID") {
    return { audit, signal: null, skipReason: `DATA_QUALITY_${audit.state}` };
  }

  const bars = audit.validCandles;
  const idx = bars.length - 1;
  const curr = bars[idx]!;
  const prev = bars[idx - 1]!;
  const prev4 = bars[idx - 4];
  if (!prev4 || curr.closeTime <= input.experimentStartedAtMs) {
    return { audit, signal: null, skipReason: "NO_ELIGIBLE_FORWARD_BAR" };
  }

  const atrSeries = atr(bars, EXP08_FROZEN_SPEC.atrPeriod);
  const atrCurr = atrSeries[idx];
  const atrPrev = atrSeries[idx - 1];
  if (!atrCurr || !atrPrev || atrCurr <= 0 || atrPrev <= 0) {
    return { audit, signal: null, skipReason: "ATR_UNAVAILABLE" };
  }

  // Causal volume z-score (20-bar window ending at idx-1 for shock bar)
  if (idx < 21) return { audit, signal: null, skipReason: "INSUFFICIENT_VOL_WINDOW" };
  const volSlice = bars.slice(idx - 20, idx).map((b) => b.volume ?? 0);
  const volMean = volSlice.reduce((a, b) => a + b, 0) / volSlice.length;
  const volStd = Math.sqrt(volSlice.reduce((a, b) => a + (b - volMean) ** 2, 0) / volSlice.length);
  const volZPrev = volStd > 0 ? ((prev.volume ?? 0) - volMean) / volStd : 0;

  const prevPrevClose = bars[idx - 2]!.close;
  const trPrev = Math.max(prev.high - prev.low, Math.abs(prev.high - prevPrevClose), Math.abs(prev.low - prevPrevClose));
  const move3Prev = prev.close - prev4.close;

  const isShockDown =
    trPrev >= EXP08_FROZEN_SPEC.trMult * atrPrev &&
    volZPrev >= EXP08_FROZEN_SPEC.volZMin &&
    move3Prev <= -EXP08_FROZEN_SPEC.extAtr * atrPrev &&
    prev.close < prev.open;

  const currRange = curr.high - curr.low;
  const prevRange = prev.high - prev.low;
  const isStabilization = curr.close > curr.open && currRange < prevRange;

  if (!isShockDown || !isStabilization) {
    return { audit, signal: null, skipReason: null };
  }

  const entryPrice = curr.close;
  const shockLow = Math.min(prev.low, curr.low);
  const stopLossPrice = shockLow - EXP08_FROZEN_SPEC.atrStopBuffer * atrCurr;
  const risk = Math.abs(entryPrice - stopLossPrice);
  if (risk <= 0 || !Number.isFinite(risk)) {
    return { audit, signal: null, skipReason: "INVALID_RISK_DISTANCE" };
  }
  const targetPrice = entryPrice + EXP08_FROZEN_SPEC.rrTarget * risk;

  const regCurr = detectMarketRegimeV2({
    instrument: input.symbol,
    timeframe: "1h",
    candles: bars.slice(-120),
    evaluationTimestamp: curr.closeTime
  });
  const regPrev = detectMarketRegimeV2({
    instrument: input.symbol,
    timeframe: "1h",
    candles: bars.slice(-124, -3),
    evaluationTimestamp: bars[idx - 3]!.closeTime
  });
  const transitions = detectCausalRegimeTransitions([regPrev, regCurr]);

  const shockFeat = computeCausalShockFeatures({
    symbol: input.symbol,
    timeframe: "1h",
    candles: bars,
    ...(input.btcCandles ? { btcCandles: input.btcCandles } : {}),
    evaluationTimestamp: curr.closeTime
  });

  const eventKey = `evt_${deterministicHexHash(
    `${EXP08_FORWARD_EXPERIMENT_ID}|${input.symbol}|1h|${curr.closeTime}`
  ).slice(0, 20)}`;
  const signalKey = `sig_${deterministicHexHash(
    `${EXP08_FORWARD_EXPERIMENT_ID}|${EXP08_FROZEN_CONFIG_HASH}|${input.symbol}|${curr.closeTime}`
  ).slice(0, 24)}`;

  return {
    audit,
    signal: {
      signalKey,
      eventKey,
      symbol: input.symbol,
      timeframe: "1h",
      direction: "LONG",
      configurationHash: EXP08_FROZEN_CONFIG_HASH,
      evaluationTimestamp: curr.closeTime,
      candleOpenTimestamp: curr.openTime,
      candleCloseTimestamp: curr.closeTime,
      entryPrice: Number(entryPrice.toFixed(8)),
      stopLossPrice: Number(stopLossPrice.toFixed(8)),
      targetPrice: Number(targetPrice.toFixed(8)),
      entryAtrPct: shockFeat?.atrPct ?? Number(((atrCurr / entryPrice) * 100).toFixed(4)),
      regimeSnapshotId: regCurr.snapshotKey,
      transitionId: transitions[0]?.transitionId ?? null,
      shockFeatures: {
        eventKey,
        symbol: input.symbol,
        timeframe: "1h",
        direction: "LONG",
        evaluationTimestamp: curr.closeTime,
        atrPct: shockFeat?.atrPct ?? 1.2,
        rangeAtrRatio: shockFeat?.rangeAtrRatio ?? 2.2,
        threeBarReturnAtr: shockFeat?.threeBarReturnAtr ?? -3.0,
        btcCorrelation60: shockFeat?.btcCorrelation60 ?? 0.7,
        btcLedShock: shockFeat?.btcLedShock ?? false
      }
    },
    skipReason: null
  };
}

/**
 * Anytime-valid empirical sequential confidence sequence for forward monitoring.
 * Prevents repeated-peeking false-positive inflation across review checkpoints (30, 50, 75, 100, 150).
 */
export function computeSequentialConfidenceSequence(input: {
  netRs: number[];
  effectiveSampleSize: number;
  alpha?: number;
}): {
  meanNetR: number;
  sequentialHalfWidth: number;
  lowerBound: number;
  upperBound: number;
  statisticallyProvenPositive: boolean;
  reviewMilestone: string;
} {
  const n = input.netRs.length;
  const nEff = Math.max(1, input.effectiveSampleSize);
  const alpha = input.alpha ?? 0.003333;
  const milestone =
    n >= 150 ? "150+" : n >= 100 ? "100" : n >= 75 ? "75" : n >= 50 ? "50" : n >= 30 ? "30" : "PRE_30_OPERATIONAL";

  if (n < 2) {
    return {
      meanNetR: n === 1 ? Number(input.netRs[0]!.toFixed(4)) : 0,
      sequentialHalfWidth: 0,
      lowerBound: 0,
      upperBound: 0,
      statisticallyProvenPositive: false,
      reviewMilestone: milestone
    };
  }

  const mean = input.netRs.reduce((a, b) => a + b, 0) / n;
  const variance = input.netRs.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1);
  // Anytime-valid log-iterated boundary penalty
  const penalty = Math.log(2 / alpha) + Math.log(1 + Math.log(Math.max(1, nEff)));
  const halfWidth = Math.sqrt((2 * Math.max(1e-6, variance) * penalty) / nEff);
  const lowerBound = Number((mean - halfWidth).toFixed(4));
  const upperBound = Number((mean + halfWidth).toFixed(4));

  return {
    meanNetR: Number(mean.toFixed(4)),
    sequentialHalfWidth: Number(halfWidth.toFixed(4)),
    lowerBound,
    upperBound,
    statisticallyProvenPositive: n >= 30 && nEff >= 30 && lowerBound > 0,
    reviewMilestone: milestone
  };
}

export function resolveForwardOutcomeV3(input: {
  signal: ForwardSignalEvaluation;
  subsequentCandles: Candle[];
  lowerTimeframeCandles?: Candle[];
  costModelKey?: string;
}) {
  return simulateTradeOutcome({
    symbol: input.signal.symbol,
    direction: input.signal.direction,
    entry: input.signal.entryPrice,
    stopLoss: input.signal.stopLossPrice,
    targets: [input.signal.targetPrice],
    evaluatedAt: input.signal.evaluationTimestamp,
    expiresAt: input.signal.evaluationTimestamp + EXP08_FROZEN_SPEC.maxHoldBars * 3_600_000,
    subsequentCandles: input.subsequentCandles,
    ...(input.lowerTimeframeCandles ? { lowerTimeframeCandles: input.lowerTimeframeCandles } : {}),
    costModel: COST_MODELS[input.costModelKey ?? EXP08_FROZEN_SPEC.costModel]!,
    expectedBarMs: 3_600_000
  });
}

export function evaluateFrozenExp09OnLatestBar(input: {
  symbol: string;
  candles1h: Candle[];
  btcCandles1h: Candle[];
  configurationHash: string;
  experimentStartedAtMs: number;
  nowMs: number;
}): {
  audit: ForwardDataAudit;
  signal: ForwardSignalEvaluation | null;
  skipReason: string | null;
} {
  if (input.configurationHash !== EXP09_FROZEN_CONFIG_HASH) {
    throw new Error(
      `EXP-09 configuration hash mismatch: expected ${EXP09_FROZEN_CONFIG_HASH}, got ${input.configurationHash}`
    );
  }

  const audit = validateForwardCandles({
    symbol: input.symbol,
    candles: input.candles1h,
    nowMs: input.nowMs,
    experimentStartedAtMs: input.experimentStartedAtMs,
    expectedBarMs: 3_600_000,
    maxStaleMs: 4 * 3_600_000
  });
  if (audit.state === "UNAVAILABLE" || audit.state === "INVALID" || audit.state === "STALE") {
    return { audit, signal: null, skipReason: `DATA_${audit.state}` };
  }

  const valid1h = audit.validCandles;
  const btcValid1h = input.btcCandles1h
    .filter((c) => c.complete && c.closeTime <= input.nowMs)
    .sort((a, b) => a.openTime - b.openTime);

  const candles4h = buildCausalTimeframeCandles(valid1h, input.nowMs, FOUR_HOUR_MS, 4);
  const candles1d = buildCausalTimeframeCandles(valid1h, input.nowMs, ONE_DAY_MS, 24);
  const btcCandles4h = buildCausalTimeframeCandles(btcValid1h, input.nowMs, FOUR_HOUR_MS, 4);

  if (candles4h.length < 80 || candles1d.length < 30 || btcCandles4h.length < 60) {
    return { audit, signal: null, skipReason: "INSUFFICIENT_HTF_BARS" };
  }

  const curr4h = candles4h[candles4h.length - 1]!;
  if (!curr4h.complete || curr4h.openTime < input.experimentStartedAtMs || curr4h.closeTime <= input.experimentStartedAtMs) {
    return { audit, signal: null, skipReason: "NO_ELIGIBLE_FORWARD_BAR" };
  }

  const sigs = evaluateCanonicalHtfA2Bfg({
    symbol: input.symbol,
    candles4h: candles4h.slice(-120),
    candles1d: candles1d.slice(-60),
    candles1h: valid1h.slice(-120),
    btcCandles4h: btcCandles4h.slice(-120)
  });

  if (sigs.length === 0) {
    return { audit, signal: null, skipReason: "NO_SETUP" };
  }

  const s = sigs[0]!;
  const shockFeat = computeCausalShockFeatures({
    symbol: input.symbol,
    timeframe: "4h",
    candles: candles4h.slice(-120),
    btcCandles: btcCandles4h.slice(-120),
    evaluationTimestamp: curr4h.closeTime
  });

  const signalKey = `fwd_${deterministicHexHash(
    `${EXP09_FORWARD_EXPERIMENT_ID}|${input.configurationHash}|${input.symbol}|4h|${curr4h.closeTime}|SHORT`
  ).slice(0, 32)}`;

  return {
    audit,
    signal: {
      signalKey,
      eventKey: s.eventKey,
      symbol: input.symbol,
      timeframe: "4h",
      direction: "SHORT",
      configurationHash: input.configurationHash,
      evaluationTimestamp: curr4h.closeTime,
      candleOpenTimestamp: curr4h.openTime,
      candleCloseTimestamp: curr4h.closeTime,
      entryPrice: Number(s.entryPrice.toFixed(8)),
      stopLossPrice: Number(s.stopLossPrice.toFixed(8)),
      targetPrice: Number((s.targets[0] ?? s.entryPrice * 0.96).toFixed(8)),
      entryAtrPct: shockFeat?.atrPct ?? s.entryAtrPct,
      regimeSnapshotId: s.regime.snapshotKey,
      transitionId: null,
      shockFeatures: {
        eventKey: s.eventKey,
        symbol: input.symbol,
        timeframe: "4h",
        direction: "SHORT",
        evaluationTimestamp: curr4h.closeTime,
        atrPct: shockFeat?.atrPct ?? s.entryAtrPct,
        rangeAtrRatio: shockFeat?.rangeAtrRatio ?? 1.0,
        threeBarReturnAtr: shockFeat?.threeBarReturnAtr ?? 0,
        btcCorrelation60: shockFeat?.btcCorrelation60 ?? 0.7,
        btcLedShock: shockFeat?.btcLedShock ?? false
      }
    },
    skipReason: null
  };
}

export function resolveExp09OutcomeV3(input: {
  signal: ForwardSignalEvaluation;
  subsequentCandles: Candle[];
  costModelKey?: string;
}) {
  return simulateTradeOutcome({
    symbol: input.signal.symbol,
    direction: "SHORT",
    entry: input.signal.entryPrice,
    stopLoss: input.signal.stopLossPrice,
    targets: [input.signal.targetPrice],
    evaluatedAt: input.signal.evaluationTimestamp,
    expiresAt: input.signal.evaluationTimestamp + EXP09_FROZEN_SPEC.maxHoldHours * 3_600_000,
    subsequentCandles: input.subsequentCandles,
    costModel: COST_MODELS[input.costModelKey ?? EXP09_FROZEN_SPEC.costModel]!,
    expectedBarMs: 3_600_000
  });
}

export function clusterForwardSignals(signals: ForwardSignalEvaluation[]) {
  return assignCausalShockClusters({ events: signals.map((s) => s.shockFeatures) });
}
