import {
  enforceAiReadOnlyGuard,
  type AiExplanationEnvelope,
  type DeterministicSignalSnapshot,
  type KnowledgeCitationRef
} from "./ai-kb-guard.js";
import { replayChronologicalEquity, type ChronologicalEquityReplayResult } from "./chronological-equity-replay.js";
import type { NextGenMarketConditionSnapshot } from "./nextgen-market-intelligence.js";
import type { CalibrationDriftReport } from "./nextgen-signal-portfolio-intel.js";
import type { StrategySelectionIntelligence } from "./nextgen-strategy-intelligence.js";
import type { ResearchTradeEvidence } from "./research-trade-evidence.js";
import {
  computeClusterAdjustedStatistics,
  type ClusterAdjustedStatistics
} from "./trade-clustering-and-stats.js";

export type DegradationSeverity = "HEALTHY" | "WATCH" | "DEGRADED" | "CRITICAL" | "INSUFFICIENT";

export type EdgeHistoryState =
  | "INSUFFICIENT_EVIDENCE"
  | "NO_PROVEN_EDGE"
  | "PROVEN_EDGE_INTACT"
  | "PROVEN_EDGE_DEGRADED";

export type StrategyDegradationReport = {
  strategyId: string;
  configHash: string;
  previouslyQualified: boolean;
  edgeHistoryState: EdgeHistoryState;
  severity: DegradationSeverity;
  sampleCount: number;
  minRequiredSamples: number;
  rollingExpectancyR: number | null;
  rollingProfitFactor: number | null;
  rollingMaxDrawdownPct: number | null;
  calibrationDriftDetected: boolean;
  dataQualityScore: number;
  triggers: string[];
  recommendedAction: "MONITOR" | "REVIEW" | "KEEP_DISABLED" | "COLLECT_MORE_EVIDENCE";
  autoRetrainAllowed: false;
  autoPromotionAllowed: false;
};

export type LearningOutcomeEvidence = {
  evidenceId: string;
  recordedAt: string;
  strategyId: string;
  configHash: string;
  symbol: string;
  timeframe: string;
  marketCondition: {
    regime: string;
    regimeConfidence: number | null;
    volatilityState: string;
    trendDirection: string;
    dataIntegrityScore: number;
  };
  strategyCompatibility: string;
  realized: {
    netReturnR: number;
    mfeR: number;
    maeR: number;
    costBps: number;
    won: boolean;
  };
  predictedProb: number | null;
  autoRetrainAllowed: false;
};

export function detectStrategyDegradation(input: {
  strategyId: string;
  configHash: string;
  rollingReturnsR: readonly number[];
  rollingDrawdownPct: number | null;
  dataQualityScore: number;
  calibrationDrift?: CalibrationDriftReport | null;
  minRequiredSamples?: number;
  previouslyQualified?: boolean;
  baselineExpectancyR?: number | null;
}): StrategyDegradationReport {
  const minSamples = input.minRequiredSamples ?? 30;
  const previouslyQualified = input.previouslyQualified ?? false;
  const valid = input.rollingReturnsR.filter(Number.isFinite);
  const n = valid.length;
  const calDrift = Boolean(input.calibrationDrift?.driftDetected);
  const triggers: string[] = [];

  if (n < minSamples) {
    if (input.dataQualityScore < 70) triggers.push(`LOW_DATA_QUALITY:${input.dataQualityScore}`);
    if (calDrift) triggers.push("CALIBRATION_DRIFT_DETECTED");
    if (!previouslyQualified) triggers.push("NEVER_QUALIFIED");
    return {
      strategyId: input.strategyId,
      configHash: input.configHash,
      previouslyQualified,
      edgeHistoryState: "INSUFFICIENT_EVIDENCE",
      severity: "INSUFFICIENT",
      sampleCount: n,
      minRequiredSamples: minSamples,
      rollingExpectancyR: n > 0 ? Number((valid.reduce((a, b) => a + b, 0) / n).toFixed(4)) : null,
      rollingProfitFactor: null,
      rollingMaxDrawdownPct: input.rollingDrawdownPct,
      calibrationDriftDetected: calDrift,
      dataQualityScore: input.dataQualityScore,
      triggers: triggers.length > 0 ? triggers : [`INSUFFICIENT_SAMPLES:${n}<${minSamples}`],
      recommendedAction: "COLLECT_MORE_EVIDENCE",
      autoRetrainAllowed: false,
      autoPromotionAllowed: false
    };
  }

  const exp = valid.reduce((a, b) => a + b, 0) / n;
  const grossWin = valid.filter((r) => r > 0).reduce((a, b) => a + b, 0);
  const grossLoss = Math.abs(valid.filter((r) => r < 0).reduce((a, b) => a + b, 0));
  const pf = grossLoss > 0 ? grossWin / grossLoss : grossWin > 0 ? 99 : 0;

  if (!previouslyQualified) triggers.push("NEVER_QUALIFIED");
  if (
    input.baselineExpectancyR !== undefined &&
    input.baselineExpectancyR !== null &&
    input.baselineExpectancyR - exp > 0.25
  ) {
    triggers.push(`BASELINE_DECAY:${input.baselineExpectancyR.toFixed(4)}->${exp.toFixed(4)}`);
  }

  if (exp < -0.1) triggers.push(`NEGATIVE_EXPECTANCY:${exp.toFixed(4)}R`);
  else if (exp < 0) triggers.push(`SUB_BREAKEVEN_EXPECTANCY:${exp.toFixed(4)}R`);

  if (pf < 0.85) triggers.push(`LOW_PF:${pf.toFixed(3)}`);
  else if (pf < 1.0) triggers.push(`SUB_1_PF:${pf.toFixed(3)}`);

  if (input.rollingDrawdownPct !== null && input.rollingDrawdownPct > 20) {
    triggers.push(`EXCESS_DRAWDOWN:${input.rollingDrawdownPct.toFixed(2)}%`);
  }
  if (calDrift) triggers.push("CALIBRATION_DRIFT_DETECTED");
  if (input.dataQualityScore < 70) triggers.push(`LOW_DATA_QUALITY:${input.dataQualityScore}`);

  let severity: DegradationSeverity = "HEALTHY";
  if (
    exp < -0.1 ||
    pf < 0.85 ||
    (input.rollingDrawdownPct !== null && input.rollingDrawdownPct > 25)
  ) {
    severity = "CRITICAL";
  } else if (exp < 0 || pf < 1.0 || calDrift || input.dataQualityScore < 70) {
    severity = "DEGRADED";
  } else if (
    (input.rollingDrawdownPct !== null && input.rollingDrawdownPct > 15) ||
    exp < 0.03
  ) {
    severity = "WATCH";
  }

  const edgeHistoryState: EdgeHistoryState = !previouslyQualified
    ? "NO_PROVEN_EDGE"
    : severity === "CRITICAL" || severity === "DEGRADED"
      ? "PROVEN_EDGE_DEGRADED"
      : "PROVEN_EDGE_INTACT";

  const recommendedAction: StrategyDegradationReport["recommendedAction"] =
    severity === "CRITICAL" || severity === "DEGRADED" || !previouslyQualified
      ? "KEEP_DISABLED"
      : severity === "WATCH"
        ? "REVIEW"
        : "MONITOR";

  return {
    strategyId: input.strategyId,
    configHash: input.configHash,
    previouslyQualified,
    edgeHistoryState,
    severity,
    sampleCount: n,
    minRequiredSamples: minSamples,
    rollingExpectancyR: Number(exp.toFixed(4)),
    rollingProfitFactor: Number(pf.toFixed(4)),
    rollingMaxDrawdownPct: input.rollingDrawdownPct,
    calibrationDriftDetected: calDrift,
    dataQualityScore: input.dataQualityScore,
    triggers,
    recommendedAction,
    autoRetrainAllowed: false,
    autoPromotionAllowed: false
  };
}

export function buildLearningOutcomeEvidence(input: {
  evidenceId: string;
  recordedAt: string;
  symbol: string;
  timeframe: string;
  marketSnapshot: NextGenMarketConditionSnapshot;
  strategyIntelligence: StrategySelectionIntelligence;
  netReturnR: number;
  mfeR: number;
  maeR: number;
  costBps: number;
  predictedProb: number | null;
}): LearningOutcomeEvidence {
  return {
    evidenceId: input.evidenceId,
    recordedAt: input.recordedAt,
    strategyId: input.strategyIntelligence.strategyId,
    configHash: input.strategyIntelligence.configHash,
    symbol: input.symbol,
    timeframe: input.timeframe,
    marketCondition: {
      regime: input.marketSnapshot.regime,
      regimeConfidence: input.marketSnapshot.regimeConfidence,
      volatilityState: input.marketSnapshot.volatilityState,
      trendDirection: input.marketSnapshot.trendDirection,
      dataIntegrityScore: input.marketSnapshot.dataIntegrityScore
    },
    strategyCompatibility: input.strategyIntelligence.currentRegimeCompatibility,
    realized: {
      netReturnR: Number(input.netReturnR.toFixed(4)),
      mfeR: Number(input.mfeR.toFixed(4)),
      maeR: Number(input.maeR.toFixed(4)),
      costBps: input.costBps,
      won: input.netReturnR > 0
    },
    predictedProb: input.predictedProb,
    autoRetrainAllowed: false
  };
}

export function buildGroundedResearchExplanation(input: {
  deterministic: DeterministicSignalSnapshot;
  citations: KnowledgeCitationRef[];
  narrativeSummary: string;
  snapshotHash: string;
  proposedOverrides?: Partial<DeterministicSignalSnapshot>;
}) {
  const aiEnvelope: AiExplanationEnvelope = {
    provider: "deterministic_fallback",
    model: "research-kb-grounded-v1",
    promptVersion: "ng-kb-v1",
    snapshotHash: input.snapshotHash,
    citations: input.citations,
    narrativeSummary: input.narrativeSummary,
    ...(input.proposedOverrides !== undefined ? { proposedOverrides: input.proposedOverrides } : {})
  };
  return enforceAiReadOnlyGuard({
    deterministic: input.deterministic,
    aiEnvelope
  });
}

export type ReconstructionCoverageSummary = {
  totalTrades: number;
  mfeCoveragePct: number;
  maeCoveragePct: number;
  exitRegimeCoveragePct: number;
  ambiguousCount: number;
  insufficientCandleCount: number;
};

export type TradeEvidenceDegradationResult = {
  degradation: StrategyDegradationReport;
  oosReplay: ChronologicalEquityReplayResult;
  clusterStats: ClusterAdjustedStatistics;
  reconstructionCoverage: ReconstructionCoverageSummary;
};

/**
 * Evaluates strategy degradation directly from chronological ResearchTradeEvidence,
 * composing replayChronologicalEquity, computeClusterAdjustedStatistics, and detectStrategyDegradation.
 */
export function evaluateDegradationFromTradeEvidence(input: {
  strategyId: string;
  configHash: string;
  trades: readonly ResearchTradeEvidence[];
  dataQualityScore: number;
  previouslyQualified?: boolean;
  calibrationDrift?: CalibrationDriftReport | null;
}): TradeEvidenceDegradationResult {
  const trainValTrades = input.trades.filter((t) => t.split === "TRAIN" || t.split === "VAL");
  const oosTrades = input.trades.filter((t) => t.split === "OOS" || t.split === "FORWARD");
  const evalTrades = oosTrades.length > 0 ? oosTrades : input.trades;

  const tvReplay =
    trainValTrades.length > 0
      ? replayChronologicalEquity({ trades: trainValTrades, includeCurve: false })
      : null;
  const oosReplay = replayChronologicalEquity({ trades: evalTrades, includeCurve: false });
  const clusterStats = computeClusterAdjustedStatistics({
    strategyId: input.strategyId,
    regime: null,
    trades: evalTrades
  });

  const oosReturns = evalTrades
    .filter((t) => t.lifecycleStatus === "CLOSED" && t.netReturnR !== null)
    .sort((a, b) => Date.parse(a.exitTimestamp!) - Date.parse(b.exitTimestamp!))
    .map((t) => t.netReturnR!);

  const degradation = detectStrategyDegradation({
    strategyId: input.strategyId,
    configHash: input.configHash,
    rollingReturnsR: oosReturns,
    rollingDrawdownPct: oosReplay.maxDrawdownPct,
    dataQualityScore: input.dataQualityScore,
    calibrationDrift: input.calibrationDrift ?? null,
    previouslyQualified: input.previouslyQualified ?? false,
    baselineExpectancyR: tvReplay?.netExpectancyR ?? null
  });

  if (clusterStats.evidenceStatus === "INSUFFICIENT" && degradation.severity !== "INSUFFICIENT") {
    degradation.triggers.push(`LOW_CLUSTER_EVIDENCE:clusters=${clusterStats.clusterCount}`);
  }

  const totalT = input.trades.length;
  const pct = (c: number) => (totalT > 0 ? Number(((c / totalT) * 100).toFixed(1)) : 0);
  const mfeOk = input.trades.filter((t) => t.mfeR !== null).length;
  const maeOk = input.trades.filter((t) => t.maeR !== null).length;
  const exitRegOk = input.trades.filter((t) => t.exitRegime !== null).length;
  const ambiguousCount = input.trades.filter((t) => t.reconstructionStatus === "INTRABAR_ORDER_AMBIGUOUS").length;
  const insufficientCandleCount = input.trades.filter((t) => t.reconstructionStatus === "INSUFFICIENT_CANDLE_DATA").length;

  return {
    degradation,
    oosReplay,
    clusterStats,
    reconstructionCoverage: {
      totalTrades: totalT,
      mfeCoveragePct: pct(mfeOk),
      maeCoveragePct: pct(maeOk),
      exitRegimeCoveragePct: pct(exitRegOk),
      ambiguousCount,
      insufficientCandleCount
    }
  };
}
