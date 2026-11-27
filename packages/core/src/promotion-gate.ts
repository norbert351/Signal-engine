export type PromotionState =
  | "REGISTERED"
  | "RESEARCHING"
  | "VALIDATING"
  | "INSUFFICIENT_SAMPLE"
  | "FAILED"
  | "RESEARCH_PASS"
  | "SHADOW_ELIGIBLE"
  | "SHADOW_TESTING"
  | "SHADOW_PASS"
  | "APPROVAL_PENDING"
  | "APPROVED"
  | "REJECTED";

export type PromotionDecisionOutcome = "RESEARCH_PASS" | "FAILED" | "INSUFFICIENT_SAMPLE";

export interface PromotionThresholds {
  minTotalTrades: number;
  minOosTrades: number;
  minOosNetExpectancy: number;
  minOosProfitFactor: number;
  minOverallProfitFactor: number;
  maxDrawdown: number;
  minWalkForwardPositiveRatio: number;
}

export const DEFAULT_PROMOTION_THRESHOLDS: PromotionThresholds = {
  minTotalTrades: 100,
  minOosTrades: 30,
  minOosNetExpectancy: 0,
  minOosProfitFactor: 1.15,
  minOverallProfitFactor: 1.0,
  maxDrawdown: 0.2,
  minWalkForwardPositiveRatio: 0.5
};

export interface PromotionCandidateEvidence {
  candidateId: string;
  candidateName: string;
  strategyKey: string;
  implementationVersion: string;
  researchFamily: string;
  timeframe: string;
  instrumentsTested: string[];
  datasetVersion: string;
  dataQualityStatus: "VALID" | "DEGRADED" | "INVALID";
  costModelVersion: string;
  experimentRef?: string;
  totalTrades: number;
  oosTrades: number;
  oosNetExpectancy: number;
  oosProfitFactor: number;
  overallProfitFactor: number;
  maxDrawdown: number;
  winRate: number;
  conservativeNetExpectancy?: number;
  isolatedParameterPeak?: boolean;
  crossSymbolConsistent?: boolean;
  regimeConsistent?: boolean;
  walkForwardFolds?: number;
  walkForwardPositiveFolds?: number;
  sourceCitationsVerified?: boolean;
  implementationParityVerified?: boolean;
  agentGroundedAccuracy?: number;
  agentUnsupportedClaimRate?: number;
}

export interface PromotionGateCheck {
  checkName: string;
  dimension: "statistical" | "robustness" | "execution_realism" | "research_quality" | "agent_evidence";
  passed: boolean;
  actual: string;
  required: string;
  blocking: boolean;
}

export interface PromotionDecisionReport {
  candidateId: string;
  candidateName: string;
  strategyKey: string;
  researchFamily: string;
  timeframe: string;
  instrumentsTested: string[];
  decision: PromotionDecisionOutcome;
  promotionState: PromotionState;
  autoActivateAllowed: false;
  decisionTimestamp: string;
  candidateVersion: string;
  datasetVersion: string;
  costModelVersion: string;
  experimentRef: string | null;
  compositeScore: number;
  compositeFormula: string;
  thresholds: PromotionThresholds;
  checks: PromotionGateCheck[];
  failedChecks: string[];
  missingEvidence: string[];
  dimensions: {
    statisticalPerformance: {
      totalTrades: number;
      oosTrades: number;
      oosNetExpectancy: number;
      oosProfitFactor: number;
      overallProfitFactor: number;
      maxDrawdown: number;
      winRate: number;
    };
    robustness: {
      walkForwardPositiveRatio: number | null;
      isolatedParameterPeak: boolean;
      crossSymbolConsistent: boolean;
      regimeConsistent: boolean;
    };
    executionRealism: {
      costModelVersion: string;
      conservativeNetExpectancy: number | null;
    };
    researchQuality: {
      datasetVersion: string;
      dataQualityStatus: string;
      sourceCitationsVerified: boolean;
      implementationParityVerified: boolean;
    };
    agentEvidence: {
      agentGroundedAccuracy: number | null;
      agentUnsupportedClaimRate: number | null;
    };
  };
  reviewerStatus: "automated_gate_only";
  explanation: string;
}

export class ResearchPromotionGateService {
  static evaluate(
    evidence: PromotionCandidateEvidence,
    thresholds: PromotionThresholds = DEFAULT_PROMOTION_THRESHOLDS
  ): PromotionDecisionReport {
    const checks: PromotionGateCheck[] = [];
    const missingEvidence: string[] = [];

    const reproducible =
      Boolean(evidence.datasetVersion) &&
      Boolean(evidence.implementationVersion) &&
      Boolean(evidence.costModelVersion);

    if (!evidence.datasetVersion) missingEvidence.push("datasetVersion");
    if (!evidence.costModelVersion) missingEvidence.push("costModelVersion");
    if (evidence.agentGroundedAccuracy === undefined) missingEvidence.push("agentGroundedAccuracy");

    const wfRatio =
      evidence.walkForwardFolds && evidence.walkForwardFolds > 0
        ? (evidence.walkForwardPositiveFolds ?? 0) / evidence.walkForwardFolds
        : null;

    checks.push(
      {
        checkName: "dataset_integrity",
        dimension: "research_quality",
        passed: evidence.dataQualityStatus !== "INVALID",
        actual: evidence.dataQualityStatus,
        required: "VALID or DEGRADED",
        blocking: true
      },
      {
        checkName: "reproducibility_metadata",
        dimension: "research_quality",
        passed: reproducible,
        actual: reproducible ? "present" : "missing",
        required: "datasetVersion + implementationVersion + costModelVersion",
        blocking: true
      },
      {
        checkName: "total_sample_size",
        dimension: "statistical",
        passed: evidence.totalTrades >= thresholds.minTotalTrades,
        actual: String(evidence.totalTrades),
        required: `>= ${thresholds.minTotalTrades}`,
        blocking: true
      },
      {
        checkName: "oos_sample_size",
        dimension: "statistical",
        passed: evidence.oosTrades >= thresholds.minOosTrades,
        actual: String(evidence.oosTrades),
        required: `>= ${thresholds.minOosTrades}`,
        blocking: true
      },
      {
        checkName: "oos_net_expectancy",
        dimension: "statistical",
        passed: evidence.oosNetExpectancy > thresholds.minOosNetExpectancy,
        actual: evidence.oosNetExpectancy.toFixed(6),
        required: `> ${thresholds.minOosNetExpectancy}`,
        blocking: true
      },
      {
        checkName: "oos_profit_factor",
        dimension: "statistical",
        passed: evidence.oosProfitFactor >= thresholds.minOosProfitFactor,
        actual: evidence.oosProfitFactor.toFixed(4),
        required: `>= ${thresholds.minOosProfitFactor}`,
        blocking: true
      },
      {
        checkName: "overall_profit_factor",
        dimension: "statistical",
        passed: evidence.overallProfitFactor >= thresholds.minOverallProfitFactor,
        actual: evidence.overallProfitFactor.toFixed(4),
        required: `>= ${thresholds.minOverallProfitFactor}`,
        blocking: true
      },
      {
        checkName: "max_drawdown",
        dimension: "statistical",
        passed: evidence.maxDrawdown <= thresholds.maxDrawdown,
        actual: evidence.maxDrawdown.toFixed(4),
        required: `<= ${thresholds.maxDrawdown}`,
        blocking: true
      },
      {
        checkName: "parameter_stability",
        dimension: "robustness",
        passed: !evidence.isolatedParameterPeak,
        actual: evidence.isolatedParameterPeak ? "isolated_peak" : "stable",
        required: "no isolated parameter peak",
        blocking: true
      },
      {
        checkName: "walk_forward_consistency",
        dimension: "robustness",
        passed: wfRatio === null ? false : wfRatio >= thresholds.minWalkForwardPositiveRatio,
        actual: wfRatio === null ? "missing" : wfRatio.toFixed(2),
        required: `>= ${thresholds.minWalkForwardPositiveRatio}`,
        blocking: true
      }
    );

    const failedChecks = checks.filter((c) => !c.passed).map((c) => `${c.checkName} (${c.actual} vs ${c.required})`);

    const invalidDataOrRepro =
      evidence.dataQualityStatus === "INVALID" || !reproducible;
    const sampleInsufficient =
      evidence.totalTrades < thresholds.minTotalTrades ||
      evidence.oosTrades < thresholds.minOosTrades;

    const nonSampleFailed = checks.some(
      (c) => c.checkName !== "total_sample_size" && c.checkName !== "oos_sample_size" && !c.passed
    );

    let decision: PromotionDecisionOutcome;
    let promotionState: PromotionState;
    if (invalidDataOrRepro || nonSampleFailed) {
      decision = "FAILED";
      promotionState = "FAILED";
    } else if (sampleInsufficient) {
      decision = "INSUFFICIENT_SAMPLE";
      promotionState = "INSUFFICIENT_SAMPLE";
    } else if (checks.every((c) => c.passed)) {
      decision = "RESEARCH_PASS";
      promotionState = "RESEARCH_PASS";
    } else {
      decision = "FAILED";
      promotionState = "FAILED";
    }

    // Transparent, bounded composite score (0..100) for ranking only; never bypasses mandatory gates.
    const pfScore = Math.min(35, Math.max(0, (evidence.oosProfitFactor - 0.5) * 25));
    const expScore = evidence.oosNetExpectancy > 0 ? Math.min(25, evidence.oosNetExpectancy * 5000) : 0;
    const ddScore = Math.max(0, 20 * (1 - Math.min(1, evidence.maxDrawdown / 0.4)));
    const wfScore = wfRatio !== null ? wfRatio * 20 : 0;
    const compositeScore = Number((pfScore + expScore + ddScore + wfScore).toFixed(2));

    const explanation =
      decision === "RESEARCH_PASS"
        ? `Candidate ${evidence.candidateId} passed all mandatory research gates (OOS PF ${evidence.oosProfitFactor.toFixed(2)}, OOS trades ${evidence.oosTrades}). Eligible for next controlled research review only; strategy remains disabled.`
        : decision === "INSUFFICIENT_SAMPLE"
          ? `Candidate ${evidence.candidateId} returned INSUFFICIENT_SAMPLE (${evidence.totalTrades} total / ${evidence.oosTrades} OOS trades). Additional historical data required.`
          : `Candidate ${evidence.candidateId} FAILED mandatory research gates: ${failedChecks.join("; ")}.`;

    return {
      candidateId: evidence.candidateId,
      candidateName: evidence.candidateName,
      strategyKey: evidence.strategyKey,
      researchFamily: evidence.researchFamily,
      timeframe: evidence.timeframe,
      instrumentsTested: evidence.instrumentsTested,
      decision,
      promotionState,
      autoActivateAllowed: false,
      decisionTimestamp: new Date().toISOString(),
      candidateVersion: evidence.implementationVersion,
      datasetVersion: evidence.datasetVersion,
      costModelVersion: evidence.costModelVersion,
      experimentRef: evidence.experimentRef ?? null,
      compositeScore,
      compositeFormula: "min(35,max(0,(oosPF-0.5)*25)) + min(25,max(0,oosExp*5000)) + 20*(1-min(1,maxDD/0.4)) + 20*(wfPositiveRatio)",
      thresholds,
      checks,
      failedChecks,
      missingEvidence,
      dimensions: {
        statisticalPerformance: {
          totalTrades: evidence.totalTrades,
          oosTrades: evidence.oosTrades,
          oosNetExpectancy: evidence.oosNetExpectancy,
          oosProfitFactor: evidence.oosProfitFactor,
          overallProfitFactor: evidence.overallProfitFactor,
          maxDrawdown: evidence.maxDrawdown,
          winRate: evidence.winRate
        },
        robustness: {
          walkForwardPositiveRatio: wfRatio,
          isolatedParameterPeak: Boolean(evidence.isolatedParameterPeak),
          crossSymbolConsistent: Boolean(evidence.crossSymbolConsistent),
          regimeConsistent: Boolean(evidence.regimeConsistent)
        },
        executionRealism: {
          costModelVersion: evidence.costModelVersion,
          conservativeNetExpectancy: evidence.conservativeNetExpectancy ?? null
        },
        researchQuality: {
          datasetVersion: evidence.datasetVersion,
          dataQualityStatus: evidence.dataQualityStatus,
          sourceCitationsVerified: evidence.sourceCitationsVerified ?? true,
          implementationParityVerified: evidence.implementationParityVerified ?? true
        },
        agentEvidence: {
          agentGroundedAccuracy: evidence.agentGroundedAccuracy ?? null,
          agentUnsupportedClaimRate: evidence.agentUnsupportedClaimRate ?? null
        }
      },
      reviewerStatus: "automated_gate_only",
      explanation
    };
  }

  static rankCandidates(reports: PromotionDecisionReport[]): Array<PromotionDecisionReport & { rank: number }> {
    const orderRank = (state: PromotionState) =>
      state === "RESEARCH_PASS" ? 0 : state === "INSUFFICIENT_SAMPLE" ? 1 : 2;
    return [...reports]
      .sort((a, b) => {
        const tierDiff = orderRank(a.promotionState) - orderRank(b.promotionState);
        if (tierDiff !== 0) return tierDiff;
        return b.compositeScore - a.compositeScore;
      })
      .map((item, idx) => ({ ...item, rank: idx + 1 }));
  }
}
