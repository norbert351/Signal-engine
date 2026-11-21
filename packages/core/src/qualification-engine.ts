export type QualificationMaturityState =
  | "INSUFFICIENT_DATA"
  | "INSUFFICIENT_SAMPLE"
  | "IMPLEMENTATION_FAILURE"
  | "FAILED"
  | "DEGRADED"
  | "INCONCLUSIVE"
  | "RESEARCH_CANDIDATE"
  | "FORWARD_SHADOW_OBSERVATION"
  | "QUALIFIED_FOR_REVIEW"
  | "APPROVED";

export type QualificationEvidenceInput = {
  candidateId: string;
  dataQualityValid: boolean;
  implementationValid: boolean;
  noLookahead: boolean;
  noDuplicateEventInflation: boolean;
  totalTrades: number;
  oosTrades: number;
  effectiveSampleSize: number;
  overallPf: number;
  oosPf: number;
  oosNetExpectancy: number;
  maxDrawdownPct: number;
  walkForwardPositiveRatio: number;
  crossSymbolConsistent: boolean;
  forwardShadowCompletedCount: number;
  clusterCi95Lower?: number;
  statisticallySignificantAfterMultipleTesting?: boolean;
  parameterStable?: boolean;
};

export type QualificationEvaluationResult = {
  candidateId: string;
  status: QualificationMaturityState;
  failedGates: string[];
  autoApproveAllowed: false;
  historicalSummary: {
    totalTrades: number;
    oosTrades: number;
    effectiveSampleSize: number;
    overallPf: number;
    oosPf: number;
    maxDrawdownPct: number;
  };
  forwardShadowSummary: {
    completedCount: number;
    separatedFromHistorical: true;
  };
};

export function evaluateQualificationMaturity(input: QualificationEvidenceInput): QualificationEvaluationResult {
  const failedGates: string[] = [];

  if (!input.dataQualityValid) {
    return {
      candidateId: input.candidateId,
      status: "INSUFFICIENT_DATA",
      failedGates: ["dataQualityValid"],
      autoApproveAllowed: false,
      historicalSummary: {
        totalTrades: input.totalTrades,
        oosTrades: input.oosTrades,
        effectiveSampleSize: input.effectiveSampleSize,
        overallPf: input.overallPf,
        oosPf: input.oosPf,
        maxDrawdownPct: input.maxDrawdownPct
      },
      forwardShadowSummary: { completedCount: input.forwardShadowCompletedCount, separatedFromHistorical: true }
    };
  }

  if (!input.implementationValid || !input.noLookahead || !input.noDuplicateEventInflation) {
    if (!input.implementationValid) failedGates.push("implementationValid");
    if (!input.noLookahead) failedGates.push("noLookahead");
    if (!input.noDuplicateEventInflation) failedGates.push("noDuplicateEventInflation");
    return {
      candidateId: input.candidateId,
      status: "IMPLEMENTATION_FAILURE",
      failedGates,
      autoApproveAllowed: false,
      historicalSummary: {
        totalTrades: input.totalTrades,
        oosTrades: input.oosTrades,
        effectiveSampleSize: input.effectiveSampleSize,
        overallPf: input.overallPf,
        oosPf: input.oosPf,
        maxDrawdownPct: input.maxDrawdownPct
      },
      forwardShadowSummary: { completedCount: input.forwardShadowCompletedCount, separatedFromHistorical: true }
    };
  }

  if (input.totalTrades < 100) failedGates.push(`totalTrades (${input.totalTrades} < 100)`);
  if (input.oosTrades < 30) failedGates.push(`oosTrades (${input.oosTrades} < 30)`);
  if (input.effectiveSampleSize < 30) failedGates.push(`effectiveSampleSize (${input.effectiveSampleSize} < 30)`);
  if (input.overallPf < 1.0) failedGates.push(`overallPf (${input.overallPf.toFixed(4)} < 1.0)`);
  if (input.oosPf < 1.15) failedGates.push(`oosPf (${input.oosPf.toFixed(4)} < 1.15)`);
  if (input.oosNetExpectancy <= 0) failedGates.push(`oosNetExpectancy (${input.oosNetExpectancy.toFixed(4)} <= 0)`);
  if (input.maxDrawdownPct > 20) failedGates.push(`maxDrawdownPct (${input.maxDrawdownPct.toFixed(2)}% > 20%)`);
  if (input.walkForwardPositiveRatio < 0.5) failedGates.push(`walkForwardPositiveRatio (${input.walkForwardPositiveRatio.toFixed(2)} < 0.5)`);
  if (!input.crossSymbolConsistent) failedGates.push("crossSymbolConsistent");
  if (input.clusterCi95Lower === undefined) {
    failedGates.push("missingClusterCi95");
  } else if (input.clusterCi95Lower <= 0) {
    failedGates.push(`clusterCi95Lower (${input.clusterCi95Lower.toFixed(4)} <= 0)`);
  }
  if (input.statisticallySignificantAfterMultipleTesting === undefined) {
    failedGates.push("missingMultipleTestingEvidence");
  } else if (input.statisticallySignificantAfterMultipleTesting === false) {
    failedGates.push("multipleTestingNotSignificant");
  }
  if (input.parameterStable === false) {
    failedGates.push("isolatedParameterPeak");
  }

  let status: QualificationMaturityState = "FAILED";
  if (failedGates.length === 0) {
    status = "QUALIFIED_FOR_REVIEW";
  } else if (input.totalTrades < 100 || input.oosTrades < 30 || input.effectiveSampleSize < 30) {
    status = "INSUFFICIENT_SAMPLE";
  } else if (input.overallPf < 0.85 && input.oosPf < 1.0) {
    status = "DEGRADED";
  } else if (input.overallPf >= 1.0 && input.oosPf >= 1.15 && input.maxDrawdownPct > 20) {
    status = "RESEARCH_CANDIDATE";
  } else if (
    input.overallPf >= 1.0 &&
    input.oosPf >= 1.15 &&
    input.maxDrawdownPct <= 20 &&
    input.walkForwardPositiveRatio >= 0.5 &&
    input.crossSymbolConsistent &&
    input.parameterStable !== false &&
    (input.clusterCi95Lower === undefined ||
      input.clusterCi95Lower <= 0 ||
      input.statisticallySignificantAfterMultipleTesting !== true)
  ) {
    status = "INCONCLUSIVE";
  }

  return {
    candidateId: input.candidateId,
    status,
    failedGates,
    autoApproveAllowed: false,
    historicalSummary: {
      totalTrades: input.totalTrades,
      oosTrades: input.oosTrades,
      effectiveSampleSize: input.effectiveSampleSize,
      overallPf: input.overallPf,
      oosPf: input.oosPf,
      maxDrawdownPct: input.maxDrawdownPct
    },
    forwardShadowSummary: { completedCount: input.forwardShadowCompletedCount, separatedFromHistorical: true }
  };
}
