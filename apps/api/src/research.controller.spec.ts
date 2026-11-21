import { BadRequestException, NotFoundException } from "@nestjs/common";
import { describe, expect, it, vi } from "vitest";

vi.mock("@signal-engine/database", () => ({
  listResearchHypothesesDb: vi.fn(async () => [{ hypothesisId: "CTB-SR-PIN-ENGULF" }]),
  upsertResearchHypothesis: vi.fn(async (input) => ({ id: "hyp-1", ...input })),
  listResearchValidationRunsDb: vi.fn(async () => []),
  persistResearchValidationRun: vi.fn(async (input) => ({ id: "val-1", ...input })),
  listAgentEvaluationRunsDb: vi.fn(async () => []),
  persistAgentEvaluationRun: vi.fn(async (input) => ({ id: "eval-1", ...input })),
  listPromotionDecisionsDb: vi.fn(async () => [
    { candidateId: "FAIL-1", promotionState: "FAILED", compositeScore: "12.00" },
    { candidateId: "PASS-1", promotionState: "RESEARCH_PASS", compositeScore: "75.00" }
  ]),
  persistPromotionDecision: vi.fn(async (input) => ({ id: "promo-1", ...input })),
  loadKnowledgePackFromDb: vi.fn(async () => null),
  listRiskModelVersionsDb: vi.fn(async () => [{ version: "risk-engine-v1" }]),
  listRiskAssessmentsDb: vi.fn(async () => []),
  listStrategyRiskDiagnosticsDb: vi.fn(async () => []),
  listHypotheticalPositionsDb: vi.fn(async () => []),
  listTradeExcursionsDb: vi.fn(async () => []),
  listDrawdownEventsDb: vi.fn(async () => []),
  listPortfolioEquitySnapshotsDb: vi.fn(async () => []),
  listMarketEventClustersDb: vi.fn(async () => []),
  listMarketRegimeObservationsDb: vi.fn(async () => []),
  listMarketRegimeTransitionsDb: vi.fn(async () => []),
  listStrategyRegimeEvaluationsDb: vi.fn(async () => []),
  listSpecializationExperimentsDb: vi.fn(async () => []),
  listSpecializationExperimentResultsDb: vi.fn(async () => []),
  listStrategySignalsDb: vi.fn(async () => []),
  listHistoricalDatasetVersionsDb: vi.fn(async () => []),
  listRobustnessExperimentsDb: vi.fn(async () => []),
  listRobustnessExperimentFoldsDb: vi.fn(async () => []),
  listDependenceAnalysisResultsDb: vi.fn(async () => []),
  listForwardShadowQualificationReportsDb: vi.fn(async () => []),
  listForwardExperimentsDb: vi.fn(async () => [
    { experimentId: "EXP-08-FORWARD-SHADOW-V1", state: "READY", configurationHash: "b62f70677f206c08" }
  ]),
  getForwardExperimentDb: vi.fn(async (id: string) =>
    id === "EXP-08-FORWARD-SHADOW-V1"
      ? { experimentId: id, state: "READY", configurationHash: "b62f70677f206c08" }
      : null
  ),
  listForwardSignalsDb: vi.fn(async () => []),
  listForwardAuditLogsDb: vi.fn(async () => [])
}));

import { ResearchController } from "./research.controller.js";

describe("ResearchController", () => {
  it("lists hypotheses and ranks promotion decisions with RESEARCH_PASS first", async () => {
    const controller = new ResearchController();
    const hyps = await controller.listHypotheses();
    expect(hyps.total).toBe(1);

    const rankings = await controller.getRankings();
    expect(rankings.data[0]?.candidateId).toBe("PASS-1");
    expect(rankings.data[0]?.rank).toBe(1);
  });

  it("lists candidates and returns candidate details or NotFoundException", async () => {
    const controller = new ResearchController();
    const candidates = await controller.listCandidates();
    expect(candidates.total).toBe(1);
    expect(candidates.data[0]?.candidateId).toBe("CTB-SR-PIN-ENGULF");

    const detail = await controller.getCandidate("CTB-SR-PIN-ENGULF");
    expect(detail.candidateId).toBe("CTB-SR-PIN-ENGULF");

    await expect(controller.getCandidate("NON_EXISTENT")).rejects.toBeInstanceOf(NotFoundException);
  });

  it("evaluates promotion without auto-activating and rejects invalid queries", async () => {
    const controller = new ResearchController();
    await expect(controller.listValidations(undefined, "999")).rejects.toBeInstanceOf(BadRequestException);

    const decision = await controller.evaluatePromotion({
      candidateId: "WADE-SWEEP-BMS",
      candidateName: "Wade Sweep BMS",
      strategyKey: "wade-sweep-bms",
      implementationVersion: "1.0.0",
      researchFamily: "liquidity_sweep",
      timeframe: "1h",
      instrumentsTested: ["BTCUSDT"],
      datasetVersion: "ds-1",
      dataQualityStatus: "VALID",
      costModelVersion: "costs-v1",
      totalTrades: 45,
      oosTrades: 12,
      oosNetExpectancy: 0.001,
      oosProfitFactor: 1.2,
      overallProfitFactor: 0.9,
      maxDrawdown: 0.1,
      winRate: 0.35
    });
    expect(decision.decision).toBe("INSUFFICIENT_SAMPLE");
    expect(decision.autoActivateAllowed).toBe(false);
  });

  it("exposes read-only risk summary, cost models, and strategy risk diagnostics", async () => {
    const controller = new ResearchController();
    const summary = await controller.riskSummary();
    expect(summary.tradingExecution).toBe(false);
    expect(summary.actualUserAccountExposureKnown).toBe(false);
    expect(summary.strategiesEnabled).toBe(0);

    const costs = await controller.costModels();
    expect(costs.tradingExecution).toBe(false);
    expect(costs.models.length).toBeGreaterThanOrEqual(5);

    const versions = await controller.riskModelVersions();
    expect(versions.total).toBe(1);

    const regSummary = await controller.regimeSummary();
    expect(regSummary.tradingExecution).toBe(false);
    expect(regSummary.regimeVersion).toBe("regime-v2");

    const specExp = await controller.specializationExperiments();
    expect(specExp.strategiesEnabled).toBe(0);
    expect(specExp.strategiesApproved).toBe(0);

    const robSummary = await controller.robustnessSummary();
    expect(robSummary.tradingExecution).toBe(false);
    expect(robSummary.strategiesEnabled).toBe(0);
    expect(robSummary.strategiesApproved).toBe(0);
  });

  it("exposes read-only forward-shadow endpoints scoped to experiment ID", async () => {
    const controller = new ResearchController();
    const list = await controller.listForwardShadowExperiments();
    expect(list.tradingExecution).toBe(false);
    expect(list.actualUserAccountExposureKnown).toBe(false);
    expect(list.total).toBe(1);

    const status = await controller.getForwardShadowStatus("EXP-08-FORWARD-SHADOW-V1");
    expect(status.tradingExecution).toBe(false);
    expect(status.state).toBe("READY");
    expect(status.configurationHash).toBe("b62f70677f206c08");

    const perf = await controller.getForwardShadowPerformance("EXP-08-FORWARD-SHADOW-V1");
    expect(perf.sampleSufficientForPf).toBe(false);
    expect(perf.profitFactor).toBeNull();
    expect(perf.effectiveSampleSize).toBe(0);

    const clusters = await controller.getForwardShadowClusters("EXP-08-FORWARD-SHADOW-V1");
    expect(clusters.tradingExecution).toBe(false);
    const dq = await controller.getForwardShadowDataQuality("EXP-08-FORWARD-SHADOW-V1");
    expect(dq.totalSignals).toBe(0);
    const recon = await controller.getForwardShadowReconciliation("EXP-08-FORWARD-SHADOW-V1");
    expect(recon.discrepancyCount).toBe(0);

    await expect(controller.getForwardShadowExperiment("NON_EXISTENT")).rejects.toBeInstanceOf(NotFoundException);

    const specs = controller.getMultiStrategySpecs();
    expect(specs.tradingExecution).toBe(false);
    expect(specs.autoApproveAllowed).toBe(false);
    expect(specs.strategies).toHaveLength(5);

    const validation = controller.getMultiStrategyValidation();
    expect(validation.tradingExecution).toBe(false);
  });
});
