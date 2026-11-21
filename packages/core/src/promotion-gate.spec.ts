import { describe, expect, it } from "vitest";
import {
  DEFAULT_PROMOTION_THRESHOLDS,
  ResearchPromotionGateService,
  type PromotionCandidateEvidence
} from "./promotion-gate.js";
import { evaluateQualificationMaturity } from "./qualification-engine.js";

function baseEvidence(overrides: Partial<PromotionCandidateEvidence> = {}): PromotionCandidateEvidence {
  return {
    candidateId: "CAND-1",
    candidateName: "Test Candidate",
    strategyKey: "ctb-sr-pin-engulf",
    implementationVersion: "1.0.0",
    researchFamily: "price_action",
    timeframe: "1h",
    instrumentsTested: ["BTCUSDT", "ETHUSDT", "BNBUSDT", "SOLUSDT"],
    datasetVersion: "abc12345",
    dataQualityStatus: "VALID",
    costModelVersion: "costs-v1",
    totalTrades: 140,
    oosTrades: 42,
    oosNetExpectancy: 0.004,
    oosProfitFactor: 1.35,
    overallProfitFactor: 1.18,
    maxDrawdown: 0.12,
    winRate: 0.42,
    conservativeNetExpectancy: 0.002,
    isolatedParameterPeak: false,
    crossSymbolConsistent: true,
    regimeConsistent: true,
    walkForwardFolds: 4,
    walkForwardPositiveFolds: 3,
    sourceCitationsVerified: true,
    implementationParityVerified: true,
    agentGroundedAccuracy: 1.0,
    agentUnsupportedClaimRate: 0,
    ...overrides
  };
}

describe("ResearchPromotionGateService", () => {
  it("grants RESEARCH_PASS without auto-activating when all mandatory gates pass", () => {
    const decision = ResearchPromotionGateService.evaluate(baseEvidence());
    expect(decision.decision).toBe("RESEARCH_PASS");
    expect(decision.promotionState).toBe("RESEARCH_PASS");
    expect(decision.autoActivateAllowed).toBe(false);
    expect(decision.failedChecks).toEqual([]);
    expect(decision.thresholds).toEqual(DEFAULT_PROMOTION_THRESHOLDS);
  });

  it("returns INSUFFICIENT_SAMPLE when totalTrades < 100 or oosTrades < 30", () => {
    const decision = ResearchPromotionGateService.evaluate(baseEvidence({ totalTrades: 85, oosTrades: 22 }));
    expect(decision.decision).toBe("INSUFFICIENT_SAMPLE");
    expect(decision.promotionState).toBe("INSUFFICIENT_SAMPLE");
    expect(decision.autoActivateAllowed).toBe(false);
  });

  it("blocks invalid datasets with FAILED even if backtest metrics look strong", () => {
    const decision = ResearchPromotionGateService.evaluate(
      baseEvidence({ dataQualityStatus: "INVALID", oosProfitFactor: 2.5 })
    );
    expect(decision.decision).toBe("FAILED");
    expect(decision.failedChecks.some((c) => c.startsWith("dataset_integrity"))).toBe(true);
  });

  it("returns FAILED when OOS profit factor < 1.15, drawdown > 20%, or parameter peak is isolated", () => {
    const decision = ResearchPromotionGateService.evaluate(
      baseEvidence({ oosProfitFactor: 1.05, maxDrawdown: 0.25, isolatedParameterPeak: true })
    );
    expect(decision.decision).toBe("FAILED");
    expect(decision.failedChecks.length).toBeGreaterThanOrEqual(3);
  });

  it("ranks RESEARCH_PASS above INSUFFICIENT_SAMPLE above FAILED", () => {
    const pass = ResearchPromotionGateService.evaluate(baseEvidence({ candidateId: "PASS" }));
    const insuf = ResearchPromotionGateService.evaluate(baseEvidence({ candidateId: "INSUF", oosTrades: 12 }));
    const fail = ResearchPromotionGateService.evaluate(baseEvidence({ candidateId: "FAIL", oosNetExpectancy: -0.002, oosProfitFactor: 0.8 }));
    const ranked = ResearchPromotionGateService.rankCandidates([fail, insuf, pass]);
    expect(ranked.map((r) => r.candidateId)).toEqual(["PASS", "INSUF", "FAIL"]);
    expect(ranked.map((r) => r.rank)).toEqual([1, 2, 3]);
  });

  it("enforces all statistical qualification cases A through H", () => {
    const base = {
      candidateId: "CASE-TEST",
      dataQualityValid: true,
      implementationValid: true,
      noLookahead: true,
      noDuplicateEventInflation: true,
      totalTrades: 334,
      oosTrades: 70,
      effectiveSampleSize: 262,
      overallPf: 1.3271,
      oosPf: 1.8966,
      oosNetExpectancy: 0.2,
      maxDrawdownPct: 18.45,
      walkForwardPositiveRatio: 0.5,
      crossSymbolConsistent: true,
      forwardShadowCompletedCount: 0,
      clusterCi95Lower: 0.02,
      statisticallySignificantAfterMultipleTesting: true,
      parameterStable: true
    };

    // Case A: clusterCi95Lower > 0 and all other gates pass -> QUALIFIED_FOR_REVIEW
    expect(evaluateQualificationMaturity(base).status).toBe("QUALIFIED_FOR_REVIEW");

    // Case B: clusterCi95Lower === 0 -> INCONCLUSIVE
    expect(evaluateQualificationMaturity({ ...base, clusterCi95Lower: 0 }).status).toBe("INCONCLUSIVE");

    // Case C: clusterCi95Lower < 0 -> INCONCLUSIVE
    const caseC = evaluateQualificationMaturity({ ...base, clusterCi95Lower: -0.0583 });
    expect(caseC.status).toBe("INCONCLUSIVE");
    expect(caseC.failedGates).toContain("clusterCi95Lower (-0.0583 <= 0)");

    // Case D: statisticallySignificantAfterMultipleTesting === false -> INCONCLUSIVE
    const caseD = evaluateQualificationMaturity({ ...base, statisticallySignificantAfterMultipleTesting: false });
    expect(caseD.status).toBe("INCONCLUSIVE");
    expect(caseD.failedGates).toContain("multipleTestingNotSignificant");

    // Case E: parameterStable === false -> FAILED
    const caseE = evaluateQualificationMaturity({ ...base, parameterStable: false });
    expect(caseE.status).toBe("FAILED");
    expect(caseE.failedGates).toContain("isolatedParameterPeak");

    // Case F: required statistical evidence missing -> cannot silently return QUALIFIED_FOR_REVIEW
    const caseF = evaluateQualificationMaturity({
      ...base,
      clusterCi95Lower: undefined,
      statisticallySignificantAfterMultipleTesting: undefined
    });
    expect(caseF.status).toBe("INCONCLUSIVE");
    expect(caseF.failedGates).toContain("missingClusterCi95");
    expect(caseF.failedGates).toContain("missingMultipleTestingEvidence");

    // Case G: historical performance passes but statistical confidence insufficient -> INCONCLUSIVE
    expect(
      evaluateQualificationMaturity({
        ...base,
        clusterCi95Lower: -0.01,
        statisticallySignificantAfterMultipleTesting: false
      }).status
    ).toBe("INCONCLUSIVE");

    // Case H: strong strategy fails drawdown > 20% -> RESEARCH_CANDIDATE
    const caseH = evaluateQualificationMaturity({ ...base, maxDrawdownPct: 23.23 });
    expect(caseH.status).toBe("RESEARCH_CANDIDATE");
    expect(caseH.failedGates.some((g) => g.includes("maxDrawdownPct"))).toBe(true);
  });
});
