import {
  evaluatePortfolioRiskAndConcentration,
  type PortfolioRiskSummary,
  type ProgrammePortfolioTradeRecord
} from "./entry-exit-portfolio-risk.js";
import type { NextGenMarketConditionSnapshot } from "./nextgen-market-intelligence.js";
import type { StrategySelectionIntelligence } from "./nextgen-strategy-intelligence.js";
import {
  evaluateProbabilityCalibration,
  type CalibrationObservation,
  type CalibrationReport,
  type SignalQualityReport
} from "./signal-quality-engine.js";

export type FeatureDiagnosticItem = {
  feature: string;
  sampleCount: number;
  correlationWithR: number | null;
  topHalfMeanR: number | null;
  bottomHalfMeanR: number | null;
  usefulness: "USEFUL" | "WEAK" | "INSUFFICIENT_DATA";
};

export type SignalFeatureDiagnosticsReport = {
  sampleCount: number;
  acceptedCount: number;
  rejectedCount: number;
  acceptedWinRate: number | null;
  rejectedWinnerRate: number | null;
  filterNetLiftR: number | null;
  features: FeatureDiagnosticItem[];
  redundantPairs: Array<{ featureA: string; featureB: string; correlation: number }>;
};

export type CalibrationDriftReport = {
  status: "STABLE" | "DRIFT_DETECTED" | "INSUFFICIENT CALIBRATION EVIDENCE";
  validation: CalibrationReport;
  oos: CalibrationReport;
  brierDrift: number | null;
  eceDrift: number | null;
  driftDetected: boolean;
  warnings: string[];
};

export type HypotheticalPortfolioAdvisory = {
  hypotheticalOnly: true;
  actualAccountExposureKnown: false;
  riskSummary: PortfolioRiskSummary;
  activeCount: number;
  directionalConcentrationPct: { LONG: number; SHORT: number };
  byRegimeCount: Record<string, number>;
  byStrategyCount: Record<string, number>;
  byTimeframeCount: Record<string, number>;
  concentrationWarnings: string[];
};

export type NextGenSignalIntelligence = {
  version: "ng-signal-intel-v1";
  tradingExecution: false;
  hypotheticalOnly: true;
  marketSnapshot: NextGenMarketConditionSnapshot;
  strategyIntelligence: StrategySelectionIntelligence;
  signalQuality: SignalQualityReport;
  portfolioAdvisory: HypotheticalPortfolioAdvisory;
  overallAdvisoryState: "BLOCKED" | "CAUTION" | "HYPOTHETICAL_VALID";
  warnings: string[];
};

function pearsonCorr(xs: readonly number[], ys: readonly number[]): number | null {
  const n = Math.min(xs.length, ys.length);
  if (n < 5) return null;
  let sumX = 0;
  let sumY = 0;
  for (let i = 0; i < n; i++) {
    sumX += xs[i]!;
    sumY += ys[i]!;
  }
  const meanX = sumX / n;
  const meanY = sumY / n;
  let num = 0;
  let denX = 0;
  let denY = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i]! - meanX;
    const dy = ys[i]! - meanY;
    num += dx * dy;
    denX += dx * dx;
    denY += dy * dy;
  }
  const den = Math.sqrt(denX * denY);
  if (den <= 1e-12) return null;
  return Number((num / den).toFixed(4));
}

export function computeRollingReturnCorrelation(
  seriesA: readonly number[],
  seriesB: readonly number[],
  window = 20
): number | null {
  const n = Math.min(seriesA.length, seriesB.length);
  if (n < 5) return null;
  const w = Math.min(window, n);
  return pearsonCorr(seriesA.slice(n - w), seriesB.slice(n - w));
}

export function computeTimestampedRollingCorrelation(
  seriesA: ReadonlyArray<{ timestamp: number; returnVal: number }>,
  seriesB: ReadonlyArray<{ timestamp: number; returnVal: number }>,
  window = 20,
  minObservations = 5
): { correlation: number | null; alignedObservations: number } {
  const mapB = new Map<number, number>();
  for (const pt of seriesB) {
    if (Number.isFinite(pt.timestamp) && Number.isFinite(pt.returnVal)) {
      mapB.set(pt.timestamp, pt.returnVal);
    }
  }
  const aligned: Array<{ ts: number; a: number; b: number }> = [];
  for (const pt of seriesA) {
    if (!Number.isFinite(pt.timestamp) || !Number.isFinite(pt.returnVal)) continue;
    const bVal = mapB.get(pt.timestamp);
    if (bVal !== undefined) aligned.push({ ts: pt.timestamp, a: pt.returnVal, b: bVal });
  }
  aligned.sort((x, y) => x.ts - y.ts);
  if (aligned.length < Math.max(5, minObservations)) {
    return { correlation: null, alignedObservations: aligned.length };
  }
  const slice = aligned.slice(-Math.min(window, aligned.length));
  return {
    correlation: pearsonCorr(
      slice.map((x) => x.a),
      slice.map((x) => x.b)
    ),
    alignedObservations: slice.length
  };
}

export function evaluateSignalFeatureDiagnostics(
  samples: readonly {
    featureValues: Record<string, number>;
    netReturnR: number;
    accepted: boolean;
  }[]
): SignalFeatureDiagnosticsReport {
  const valid = samples.filter((s) => Number.isFinite(s.netReturnR));
  const accepted = valid.filter((s) => s.accepted);
  const rejected = valid.filter((s) => !s.accepted);

  const meanR = (xs: readonly { netReturnR: number }[]) =>
    xs.length > 0 ? Number((xs.reduce((a, b) => a + b.netReturnR, 0) / xs.length).toFixed(4)) : null;

  const acceptedWinRate =
    accepted.length > 0
      ? Number((accepted.filter((x) => x.netReturnR > 0).length / accepted.length).toFixed(4))
      : null;
  const rejectedWinnerRate =
    rejected.length > 0
      ? Number((rejected.filter((x) => x.netReturnR > 0).length / rejected.length).toFixed(4))
      : null;
  const accMean = meanR(accepted);
  const rejMean = meanR(rejected);
  const filterNetLiftR =
    accMean !== null && rejMean !== null ? Number((accMean - rejMean).toFixed(4)) : null;

  const featureNames = Array.from(
    new Set(valid.flatMap((s) => Object.keys(s.featureValues)))
  ).sort();

  const featureVectors = new Map<string, number[]>();
  const features: FeatureDiagnosticItem[] = [];

  for (const name of featureNames) {
    const pairs = valid
      .map((s) => ({ f: s.featureValues[name], r: s.netReturnR }))
      .filter((p): p is { f: number; r: number } => Number.isFinite(p.f));
    featureVectors.set(
      name,
      pairs.map((p) => p.f)
    );
    if (pairs.length < 10) {
      features.push({
        feature: name,
        sampleCount: pairs.length,
        correlationWithR: null,
        topHalfMeanR: null,
        bottomHalfMeanR: null,
        usefulness: "INSUFFICIENT_DATA"
      });
      continue;
    }
    const corr = pearsonCorr(
      pairs.map((p) => p.f),
      pairs.map((p) => p.r)
    );
    const sorted = [...pairs].sort((a, b) => a.f - b.f);
    const mid = Math.floor(sorted.length / 2);
    const bot = sorted.slice(0, mid);
    const top = sorted.slice(mid);
    const topMean = Number((top.reduce((s, x) => s + x.r, 0) / Math.max(1, top.length)).toFixed(4));
    const botMean = Number((bot.reduce((s, x) => s + x.r, 0) / Math.max(1, bot.length)).toFixed(4));
    const useful = (corr !== null && Math.abs(corr) >= 0.1) || topMean - botMean >= 0.1;

    features.push({
      feature: name,
      sampleCount: pairs.length,
      correlationWithR: corr,
      topHalfMeanR: topMean,
      bottomHalfMeanR: botMean,
      usefulness: useful ? "USEFUL" : "WEAK"
    });
  }

  const redundantPairs: Array<{ featureA: string; featureB: string; correlation: number }> = [];
  for (let i = 0; i < featureNames.length; i++) {
    for (let j = i + 1; j < featureNames.length; j++) {
      const a = featureVectors.get(featureNames[i]!) ?? [];
      const b = featureVectors.get(featureNames[j]!) ?? [];
      if (a.length !== valid.length || b.length !== valid.length) continue;
      const c = pearsonCorr(a, b);
      if (c !== null && Math.abs(c) >= 0.85) {
        redundantPairs.push({ featureA: featureNames[i]!, featureB: featureNames[j]!, correlation: c });
      }
    }
  }

  return {
    sampleCount: valid.length,
    acceptedCount: accepted.length,
    rejectedCount: rejected.length,
    acceptedWinRate,
    rejectedWinnerRate,
    filterNetLiftR,
    features,
    redundantPairs
  };
}

export function detectCalibrationDrift(input: {
  validationObservations: readonly CalibrationObservation[];
  oosObservations: readonly CalibrationObservation[];
  minSamples?: number;
}): CalibrationDriftReport {
  const minSamples = input.minSamples ?? 30;
  const validation = evaluateProbabilityCalibration(input.validationObservations, minSamples);
  const oos = evaluateProbabilityCalibration(input.oosObservations, minSamples);

  if (
    validation.status !== "CALIBRATED" ||
    oos.status !== "CALIBRATED" ||
    validation.brierScore === null ||
    oos.brierScore === null ||
    validation.ece === null ||
    oos.ece === null
  ) {
    return {
      status: "INSUFFICIENT CALIBRATION EVIDENCE",
      validation,
      oos,
      brierDrift: null,
      eceDrift: null,
      driftDetected: false,
      warnings: ["INSUFFICIENT_CALIBRATION_EVIDENCE"]
    };
  }

  const brierDrift = Number((oos.brierScore - validation.brierScore).toFixed(6));
  const eceDrift = Number((oos.ece - validation.ece).toFixed(6));
  const driftDetected = brierDrift > 0.03 || eceDrift > 0.05;
  const warnings: string[] = [];
  if (brierDrift > 0.03) warnings.push(`BRIER_DRIFT:${brierDrift}`);
  if (eceDrift > 0.05) warnings.push(`ECE_DRIFT:${eceDrift}`);

  return {
    status: driftDetected ? "DRIFT_DETECTED" : "STABLE",
    validation,
    oos,
    brierDrift,
    eceDrift,
    driftDetected,
    warnings
  };
}

export function evaluateHypotheticalPortfolioAdvisory(input: {
  trades: readonly ProgrammePortfolioTradeRecord[];
  activePositions?: ReadonlyArray<{
    symbol: string;
    strategyId: string;
    direction: "LONG" | "SHORT";
    regime?: string;
    timeframe?: string;
  }>;
  maxSameDirectionPct?: number;
}): HypotheticalPortfolioAdvisory {
  const riskSummary = evaluatePortfolioRiskAndConcentration(input.trades);
  const active = input.activePositions ?? [];
  const totalActive = active.length;
  const longs = active.filter((p) => p.direction === "LONG").length;
  const shorts = active.filter((p) => p.direction === "SHORT").length;
  const longPct = totalActive > 0 ? Number(((longs / totalActive) * 100).toFixed(1)) : 0;
  const shortPct = totalActive > 0 ? Number(((shorts / totalActive) * 100).toFixed(1)) : 0;

  const byRegimeCount: Record<string, number> = {};
  const byStrategyCount: Record<string, number> = {};
  const byTimeframeCount: Record<string, number> = {};

  for (const p of active) {
    const reg = p.regime ?? "UNKNOWN";
    const tf = p.timeframe ?? "UNKNOWN";
    byRegimeCount[reg] = (byRegimeCount[reg] ?? 0) + 1;
    byStrategyCount[p.strategyId] = (byStrategyCount[p.strategyId] ?? 0) + 1;
    byTimeframeCount[tf] = (byTimeframeCount[tf] ?? 0) + 1;
  }

  const maxDirThreshold = input.maxSameDirectionPct ?? 65;
  const concentrationWarnings: string[] = [];
  if (totalActive >= 3 && Math.max(longPct, shortPct) > maxDirThreshold) {
    concentrationWarnings.push(`DIRECTIONAL_CONCENTRATION:${Math.max(longPct, shortPct)}%`);
  }
  if (riskSummary.topSymbolPositiveSharePct > 50) {
    concentrationWarnings.push(`TOP_SYMBOL_PROFIT_CONCENTRATION:${riskSummary.topSymbolPositiveSharePct}%`);
  }

  return {
    hypotheticalOnly: true,
    actualAccountExposureKnown: false,
    riskSummary,
    activeCount: totalActive,
    directionalConcentrationPct: { LONG: longPct, SHORT: shortPct },
    byRegimeCount,
    byStrategyCount,
    byTimeframeCount,
    concentrationWarnings
  };
}

export function buildNextGenSignalIntelligence(input: {
  marketSnapshot: NextGenMarketConditionSnapshot;
  strategyIntelligence: StrategySelectionIntelligence;
  signalQuality: SignalQualityReport;
  portfolioAdvisory: HypotheticalPortfolioAdvisory;
}): NextGenSignalIntelligence {
  const warnings = [
    ...input.marketSnapshot.warnings,
    ...input.strategyIntelligence.blockingReasons,
    ...input.portfolioAdvisory.concentrationWarnings
  ];

  const blocked =
    input.marketSnapshot.dataBlocked ||
    !input.strategyIntelligence.setupValid ||
    input.strategyIntelligence.strategyStatus === "DISABLED";

  const overallAdvisoryState: NextGenSignalIntelligence["overallAdvisoryState"] = blocked
    ? "BLOCKED"
    : warnings.length > 0
      ? "CAUTION"
      : "HYPOTHETICAL_VALID";

  return {
    version: "ng-signal-intel-v1",
    tradingExecution: false,
    hypotheticalOnly: true,
    marketSnapshot: input.marketSnapshot,
    strategyIntelligence: input.strategyIntelligence,
    signalQuality: input.signalQuality,
    portfolioAdvisory: input.portfolioAdvisory,
    overallAdvisoryState,
    warnings: Array.from(new Set(warnings))
  };
}
