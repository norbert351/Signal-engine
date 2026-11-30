import { deterministicHexHash } from "./news-intelligence.js";

export const SIGNAL_QUALITY_WEIGHTS_VERSION = "sq-weights-v1-train-frozen" as const;

export const SIGNAL_QUALITY_FROZEN_WEIGHTS = {
  dataQuality: 0.1,
  regimeCompatibility: 0.12,
  htfAlignment: 0.1,
  structureConfirmation: 0.1,
  entryLocation: 0.08,
  momentum: 0.07,
  volatility: 0.06,
  srContext: 0.06,
  riskReward: 0.09,
  stopDistance: 0.07,
  expectedCostDrag: 0.07,
  portfolioCorrelation: 0.04,
  recentStrategyReliability: 0.04
} as const;

export const SIGNAL_QUALITY_WEIGHTS_HASH = deterministicHexHash(
  JSON.stringify(SIGNAL_QUALITY_FROZEN_WEIGHTS)
).slice(0, 16);

export type SignalQualityComponents = Record<keyof typeof SIGNAL_QUALITY_FROZEN_WEIGHTS, number>; // each 0..100

export type SignalQualityReport = {
  weightsVersion: typeof SIGNAL_QUALITY_WEIGHTS_VERSION;
  weightsHash: string;
  snapshotHash: string;
  components: SignalQualityComponents;
  setupQualityScore: number; // 0..100
  dataConfidence: number; // 0..1
  regimeConfidence: number; // 0..1
  strategyQualificationStatus: string;
};

function clamp0100(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.max(0, Math.min(100, v));
}

export function computeSignalQualityScore(input: {
  components: SignalQualityComponents;
  dataConfidence: number;
  regimeConfidence: number;
  strategyQualificationStatus: string;
}): SignalQualityReport {
  const sanitized = {} as SignalQualityComponents;
  let weightedSum = 0;
  for (const key of Object.keys(SIGNAL_QUALITY_FROZEN_WEIGHTS) as Array<keyof typeof SIGNAL_QUALITY_FROZEN_WEIGHTS>) {
    const val = clamp0100(input.components[key]);
    sanitized[key] = Number(val.toFixed(2));
    weightedSum += val * SIGNAL_QUALITY_FROZEN_WEIGHTS[key];
  }

  const snapshotHash = deterministicHexHash(
    JSON.stringify({ w: SIGNAL_QUALITY_WEIGHTS_HASH, c: sanitized, s: input.strategyQualificationStatus })
  ).slice(0, 16);

  return {
    weightsVersion: SIGNAL_QUALITY_WEIGHTS_VERSION,
    weightsHash: SIGNAL_QUALITY_WEIGHTS_HASH,
    snapshotHash,
    components: sanitized,
    setupQualityScore: Number(weightedSum.toFixed(2)),
    dataConfidence: Number(Math.max(0, Math.min(1, input.dataConfidence)).toFixed(4)),
    regimeConfidence: Number(Math.max(0, Math.min(1, input.regimeConfidence)).toFixed(4)),
    strategyQualificationStatus: input.strategyQualificationStatus
  };
}

export type CalibrationObservation = {
  predictedProb: number; // 0..1 from frozen train mapping
  won: boolean; // true if OOS netR > 0
};

export type CalibrationBin = {
  binRange: string;
  count: number;
  meanPredicted: number;
  empiricalWinRate: number;
  absError: number;
};

export type CalibrationReport = {
  status: "CALIBRATED" | "INSUFFICIENT CALIBRATION EVIDENCE";
  sampleSize: number;
  minRequiredSamples: number;
  brierScore: number | null;
  baselineBrierScore: number | null;
  logLoss: number | null;
  ece: number | null;
  empiricalWinRate: number | null;
  wilsonCi95: [number, number] | null;
  reliabilityBins: CalibrationBin[];
};

export function evaluateProbabilityCalibration(
  observations: readonly CalibrationObservation[],
  minRequiredSamples = 30
): CalibrationReport {
  const n = observations.length;
  if (n < minRequiredSamples) {
    return {
      status: "INSUFFICIENT CALIBRATION EVIDENCE",
      sampleSize: n,
      minRequiredSamples,
      brierScore: null,
      baselineBrierScore: null,
      logLoss: null,
      ece: null,
      empiricalWinRate: null,
      wilsonCi95: null,
      reliabilityBins: []
    };
  }

  const eps = 1e-6;
  let brierSum = 0;
  let logLossSum = 0;
  let wins = 0;

  for (const o of observations) {
    const p = Math.max(eps, Math.min(1 - eps, o.predictedProb));
    const y = o.won ? 1 : 0;
    wins += y;
    brierSum += (p - y) ** 2;
    logLossSum += -(y * Math.log(p) + (1 - y) * Math.log(1 - p));
  }

  const baseRate = wins / n;
  const baselineBrierScore = baseRate * (1 - baseRate);

  const bins: CalibrationBin[] = [];
  let ece = 0;
  for (let b = 0; b < 5; b++) {
    const lo = b * 0.2;
    const hi = (b + 1) * 0.2;
    const inBin = observations.filter((o) =>
      b === 4 ? o.predictedProb >= lo && o.predictedProb <= hi : o.predictedProb >= lo && o.predictedProb < hi
    );
    if (inBin.length === 0) continue;
    const meanP = inBin.reduce((s, x) => s + x.predictedProb, 0) / inBin.length;
    const empW = inBin.filter((x) => x.won).length / inBin.length;
    const absErr = Math.abs(meanP - empW);
    ece += (inBin.length / n) * absErr;
    bins.push({
      binRange: `${lo.toFixed(1)}-${hi.toFixed(1)}`,
      count: inBin.length,
      meanPredicted: Number(meanP.toFixed(4)),
      empiricalWinRate: Number(empW.toFixed(4)),
      absError: Number(absErr.toFixed(4))
    });
  }

  // Wilson 95% CI on empirical win rate
  const z = 1.96;
  const denom = 1 + (z * z) / n;
  const center = (baseRate + (z * z) / (2 * n)) / denom;
  const half = (z * Math.sqrt((baseRate * (1 - baseRate) + (z * z) / (4 * n)) / n)) / denom;

  return {
    status: "CALIBRATED",
    sampleSize: n,
    minRequiredSamples,
    brierScore: Number((brierSum / n).toFixed(6)),
    baselineBrierScore: Number(baselineBrierScore.toFixed(6)),
    logLoss: Number((logLossSum / n).toFixed(6)),
    ece: Number(ece.toFixed(6)),
    empiricalWinRate: Number(baseRate.toFixed(4)),
    wilsonCi95: [Number(Math.max(0, center - half).toFixed(4)), Number(Math.min(1, center + half).toFixed(4))],
    reliabilityBins: bins
  };
}

export type SignalRejectionCode =
  | "STALE_MARKET_DATA"
  | "INCOMPLETE_CANDLE"
  | "INVALID_OHLC"
  | "MISSING_HIGHER_TIMEFRAME"
  | "REGIME_MISMATCH"
  | "INSUFFICIENT_STRUCTURE_CONFIRMATION"
  | "POOR_ENTRY_LOCATION"
  | "INVALID_STOP_DISTANCE"
  | "UNACCEPTABLE_RISK_REWARD"
  | "COST_DRAG_TOO_HIGH"
  | "PORTFOLIO_CAPACITY_REACHED"
  | "CORRELATED_EXPOSURE_LIMIT"
  | "STRATEGY_NOT_APPROVED"
  | "CONFIGURATION_HASH_MISMATCH";

export type SignalRejectionCheckInput = {
  staleData: boolean;
  incompleteCandle: boolean;
  invalidOhlc: boolean;
  missingHtf: boolean;
  regimeCompatible: boolean;
  structureConfirmed: boolean;
  entryLocationScore: number; // 0..100
  stopDistancePct: number;
  minStopDistancePct: number;
  maxStopDistancePct: number;
  rewardRisk: number;
  minRewardRisk: number;
  expectedCostR: number;
  maxCostDragR: number;
  openPositions: number;
  maxOpenPositions: number;
  sameDirectionCorrelated: number;
  maxSameDirectionCorrelated: number;
  strategyApproved: boolean;
  hashMatches: boolean;
};

export function evaluateSignalRejections(input: SignalRejectionCheckInput): {
  accepted: boolean;
  reasons: SignalRejectionCode[];
} {
  const reasons: SignalRejectionCode[] = [];
  if (input.staleData) reasons.push("STALE_MARKET_DATA");
  if (input.incompleteCandle) reasons.push("INCOMPLETE_CANDLE");
  if (input.invalidOhlc) reasons.push("INVALID_OHLC");
  if (input.missingHtf) reasons.push("MISSING_HIGHER_TIMEFRAME");
  if (!input.regimeCompatible) reasons.push("REGIME_MISMATCH");
  if (!input.structureConfirmed) reasons.push("INSUFFICIENT_STRUCTURE_CONFIRMATION");
  if (input.entryLocationScore < 25) reasons.push("POOR_ENTRY_LOCATION");
  if (
    !Number.isFinite(input.stopDistancePct) ||
    input.stopDistancePct < input.minStopDistancePct ||
    input.stopDistancePct > input.maxStopDistancePct
  ) {
    reasons.push("INVALID_STOP_DISTANCE");
  }
  if (!Number.isFinite(input.rewardRisk) || input.rewardRisk < input.minRewardRisk) {
    reasons.push("UNACCEPTABLE_RISK_REWARD");
  }
  if (input.expectedCostR > input.maxCostDragR) {
    reasons.push("COST_DRAG_TOO_HIGH");
  }
  if (input.openPositions >= input.maxOpenPositions) {
    reasons.push("PORTFOLIO_CAPACITY_REACHED");
  }
  if (input.sameDirectionCorrelated >= input.maxSameDirectionCorrelated) {
    reasons.push("CORRELATED_EXPOSURE_LIMIT");
  }
  if (!input.strategyApproved) reasons.push("STRATEGY_NOT_APPROVED");
  if (!input.hashMatches) reasons.push("CONFIGURATION_HASH_MISMATCH");

  return { accepted: reasons.length === 0, reasons };
}
