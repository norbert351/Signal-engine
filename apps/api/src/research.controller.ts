import fs from "node:fs";
import path from "node:path";
import { BadRequestException, Body, Controller, Get, NotFoundException, Param, Post, Query, UseGuards } from "@nestjs/common";
import {
  ALPHA_STRATEGY_SPECS,
  AgentEvaluationService,
  computeAdvisoryExposure,
  computeSequentialConfidenceSequence,
  analyzeTradeDependence,
  CORE_STRATEGY_REGISTRY,
  COST_MODELS,
  DEFAULT_RESEARCH_RISK_LIMITS,
  evaluateMultiStrategyAlphaAtBar,
  EXP08_FORWARD_EXPERIMENT_ID,
  REGIME_ENGINE_V2_VERSION,
  ResearchPromotionGateService,
  RISK_MODEL_VERSION,
  StrategyEvaluationRegistry,
  TradingKnowledgeService,
  type Direction,
  type KnowledgePack,
  type PromotionCandidateEvidence
} from "@signal-engine/core";
import {
  getEventDeduplicationStatsDb,
  getMarketEventByIdOrKeyDb,
  getStrategySignalByIdOrKeyDb,
  listAgentEvaluationRunsDb,
  listDependenceAnalysisResultsDb,
  listDrawdownEventsDb,
  listForwardShadowQualificationReportsDb,
  getForwardExperimentDb,
  listForwardAuditLogsDb,
  listForwardExperimentsDb,
  listForwardSignalsDb,
  listHistoricalDatasetVersionsDb,
  listHypotheticalPositionsDb,
  listMarketEventClustersDb,
  listMarketEventsDb,
  listMarketRegimeObservationsDb,
  listMarketRegimeTransitionsDb,
  listPortfolioEquitySnapshotsDb,
  listPromotionDecisionsDb,
  listResearchHypothesesDb,
  listResearchValidationRunsDb,
  listRiskAssessmentsDb,
  listRiskModelVersionsDb,
  listRobustnessExperimentFoldsDb,
  listRobustnessExperimentsDb,
  listSpecializationExperimentResultsDb,
  listSpecializationExperimentsDb,
  listStrategyRegimeEvaluationsDb,
  listStrategyRegistryDb,
  listStrategyRejectionsDb,
  listStrategyRiskDiagnosticsDb,
  listStrategySignalsDb,
  listTradeExcursionsDb,
  loadKnowledgePackFromDb,
  persistAgentEvaluationRun,
  persistPromotionDecision,
  persistResearchValidationRun,
  upsertResearchHypothesis
} from "@signal-engine/database";
import { AdminGuard } from "./admin.guard.js";

async function loadKnowledgeSafe(): Promise<{ service: TradingKnowledgeService; pack: KnowledgePack | null }> {
  try {
    const pack = (await loadKnowledgePackFromDb()) as KnowledgePack | null;
    return { service: new TradingKnowledgeService(pack ?? null), pack: pack ?? null };
  } catch {
    return { service: new TradingKnowledgeService(null), pack: null };
  }
}

@Controller("research")
export class ResearchController {
  @Get("candidates")
  async listCandidates() {
    const [hypotheses, validations, decisions] = await Promise.all([
      listResearchHypothesesDb(),
      listResearchValidationRunsDb(undefined, 100),
      listPromotionDecisionsDb(100)
    ]);
    const latestValidationByCandidate = new Map<string, (typeof validations)[number]>();
    for (const row of validations) {
      if (!latestValidationByCandidate.has(row.hypothesisId)) {
        latestValidationByCandidate.set(row.hypothesisId, row);
      }
    }
    const latestDecisionByCandidate = new Map<string, (typeof decisions)[number]>();
    for (const row of decisions) {
      if (!latestDecisionByCandidate.has(row.candidateId)) {
        latestDecisionByCandidate.set(row.candidateId, row);
      }
    }
    const data = hypotheses.map((hypothesis) => ({
      candidateId: hypothesis.hypothesisId,
      candidateName: hypothesis.candidateName,
      strategyKey: hypothesis.strategyKey,
      researchFamily: hypothesis.researchFamily,
      implementationVersion: hypothesis.implementationVersion,
      sourceReferences: hypothesis.sourceReferences,
      sourcePageRefs: hypothesis.sourcePageRefs,
      specification: hypothesis.specification,
      latestValidation: latestValidationByCandidate.get(hypothesis.hypothesisId) ?? null,
      latestDecision: latestDecisionByCandidate.get(hypothesis.hypothesisId) ?? null
    }));
    return { data, total: data.length };
  }

  @Get("candidates/:candidateId")
  async getCandidate(@Param("candidateId") candidateId: string) {
    const [hypotheses, validations, decisions] = await Promise.all([
      listResearchHypothesesDb(),
      listResearchValidationRunsDb(candidateId, 20),
      listPromotionDecisionsDb(100)
    ]);
    const hypothesis = hypotheses.find((item) => item.hypothesisId === candidateId);
    if (!hypothesis) {
      throw new NotFoundException(`Research candidate ${candidateId} not found`);
    }
    const candidateDecisions = decisions.filter((item) => item.candidateId === candidateId);
    return {
      candidateId: hypothesis.hypothesisId,
      candidateName: hypothesis.candidateName,
      strategyKey: hypothesis.strategyKey,
      researchFamily: hypothesis.researchFamily,
      implementationVersion: hypothesis.implementationVersion,
      sourceReferences: hypothesis.sourceReferences,
      sourcePageRefs: hypothesis.sourcePageRefs,
      specification: hypothesis.specification,
      validations,
      decisions: candidateDecisions,
      latestValidation: validations[0] ?? null,
      latestDecision: candidateDecisions[0] ?? null
    };
  }

  @Get("hypotheses")
  async listHypotheses() {
    const data = await listResearchHypothesesDb();
    return { data, total: data.length };
  }

  @Post("hypotheses")
  @UseGuards(AdminGuard)
  async registerHypothesis(
    @Body()
    body: {
      hypothesisId?: unknown;
      candidateName?: unknown;
      strategyKey?: unknown;
      researchFamily?: unknown;
      sourceReferences?: unknown;
      sourcePageRefs?: unknown;
      specification?: unknown;
      implementationVersion?: unknown;
    }
  ) {
    if (
      typeof body.hypothesisId !== "string" ||
      typeof body.candidateName !== "string" ||
      typeof body.strategyKey !== "string" ||
      typeof body.researchFamily !== "string" ||
      typeof body.implementationVersion !== "string"
    ) {
      throw new BadRequestException("Invalid hypothesis specification payload");
    }
    return upsertResearchHypothesis({
      hypothesisId: body.hypothesisId,
      candidateName: body.candidateName,
      strategyKey: body.strategyKey,
      researchFamily: body.researchFamily,
      sourceReferences: Array.isArray(body.sourceReferences) ? body.sourceReferences.map(String) : [],
      sourcePageRefs: Array.isArray(body.sourcePageRefs) ? body.sourcePageRefs.map(String) : [],
      specification:
        body.specification && typeof body.specification === "object" && !Array.isArray(body.specification)
          ? (body.specification as Record<string, unknown>)
          : {},
      implementationVersion: body.implementationVersion
    });
  }

  @Get("validations")
  async listValidations(@Query("hypothesisId") hypothesisId?: string, @Query("limit") limit = "30") {
    const parsedLimit = Number(limit);
    if (!Number.isInteger(parsedLimit) || parsedLimit < 1 || parsedLimit > 100) {
      throw new BadRequestException("limit must be an integer from 1 to 100");
    }
    const data = await listResearchValidationRunsDb(hypothesisId, parsedLimit);
    return { data, total: data.length };
  }

  @Post("validations")
  @UseGuards(AdminGuard)
  async recordValidation(
    @Body()
    body: {
      hypothesisId?: unknown;
      datasetVersion?: unknown;
      costModelVersion?: unknown;
      overallMetrics?: unknown;
      oosMetrics?: unknown;
      walkForwardResults?: unknown;
      costSensitivity?: unknown;
      parameterSensitivity?: unknown;
      baselineComparisons?: unknown;
      failureReasons?: unknown;
    }
  ) {
    if (
      typeof body.hypothesisId !== "string" ||
      typeof body.datasetVersion !== "string" ||
      typeof body.costModelVersion !== "string"
    ) {
      throw new BadRequestException("hypothesisId, datasetVersion, and costModelVersion are required");
    }
    return persistResearchValidationRun({
      hypothesisId: body.hypothesisId,
      datasetVersion: body.datasetVersion,
      costModelVersion: body.costModelVersion,
      overallMetrics: (body.overallMetrics as Record<string, unknown>) ?? {},
      oosMetrics: (body.oosMetrics as Record<string, unknown>) ?? {},
      walkForwardResults: Array.isArray(body.walkForwardResults) ? body.walkForwardResults : [],
      costSensitivity: (body.costSensitivity as Record<string, unknown>) ?? {},
      parameterSensitivity: (body.parameterSensitivity as Record<string, unknown>) ?? {},
      baselineComparisons: (body.baselineComparisons as Record<string, unknown>) ?? {},
      failureReasons: Array.isArray(body.failureReasons) ? body.failureReasons.map(String) : []
    });
  }

  @Get("agent-evals")
  async listAgentEvaluations(@Query("limit") limit = "20") {
    const parsedLimit = Number(limit);
    if (!Number.isInteger(parsedLimit) || parsedLimit < 1 || parsedLimit > 100) {
      throw new BadRequestException("limit must be an integer from 1 to 100");
    }
    const data = await listAgentEvaluationRunsDb(parsedLimit);
    return { data, total: data.length };
  }

  @Post("agent-evals/run")
  @UseGuards(AdminGuard)
  async runAgentEvaluation(@Body() body: { topK?: unknown }) {
    const topK = body.topK === undefined ? 5 : Number(body.topK);
    if (!Number.isInteger(topK) || topK < 1 || topK > 20) {
      throw new BadRequestException("topK must be an integer from 1 to 20");
    }
    const { service, pack } = await loadKnowledgeSafe();
    const result = AgentEvaluationService.evaluate(service, pack, topK);
    const saved = await persistAgentEvaluationRun({
      datasetVersion: result.datasetVersion,
      topK: result.topK,
      totalCases: result.totalCases,
      passedCases: result.passedCases,
      failedCases: result.failedCases,
      metrics: result.metrics as unknown as Record<string, unknown>,
      caseResults: result.caseResults
    });
    return { ...result, id: saved?.id ?? null };
  }

  @Get("promotion/decisions")
  async listPromotionDecisions(@Query("limit") limit = "50") {
    const parsedLimit = Number(limit);
    if (!Number.isInteger(parsedLimit) || parsedLimit < 1 || parsedLimit > 100) {
      throw new BadRequestException("limit must be an integer from 1 to 100");
    }
    const data = await listPromotionDecisionsDb(parsedLimit);
    return { data, total: data.length };
  }

  @Get("promotion/rankings")
  async getRankings() {
    const rows = await listPromotionDecisionsDb(100);
    const latestByCandidate = new Map<string, (typeof rows)[number]>();
    for (const row of rows) {
      if (!latestByCandidate.has(row.candidateId)) {
        latestByCandidate.set(row.candidateId, row);
      }
    }
    const tierOrder = (state: string) => (state === "RESEARCH_PASS" ? 0 : state === "INSUFFICIENT_SAMPLE" ? 1 : 2);
    const ranked = [...latestByCandidate.values()]
      .sort((a, b) => {
        const diff = tierOrder(a.promotionState) - tierOrder(b.promotionState);
        if (diff !== 0) return diff;
        return Number(b.compositeScore) - Number(a.compositeScore);
      })
      .map((item, idx) => ({ rank: idx + 1, ...item }));
    return { data: ranked, total: ranked.length };
  }

  @Post("promotion/evaluate")
  @UseGuards(AdminGuard)
  async evaluatePromotion(@Body() body: Partial<PromotionCandidateEvidence>) {
    if (
      typeof body.candidateId !== "string" ||
      typeof body.candidateName !== "string" ||
      typeof body.strategyKey !== "string" ||
      typeof body.datasetVersion !== "string" ||
      typeof body.costModelVersion !== "string"
    ) {
      throw new BadRequestException("Missing required promotion evidence fields");
    }
    const report = ResearchPromotionGateService.evaluate(body as PromotionCandidateEvidence);
    const saved = await persistPromotionDecision({
      candidateId: report.candidateId,
      strategyKey: report.strategyKey,
      promotionState: report.promotionState,
      decision: report.decision,
      compositeScore: report.compositeScore.toFixed(2),
      datasetVersion: report.datasetVersion,
      costModelVersion: report.costModelVersion,
      candidateVersion: report.candidateVersion,
      thresholds: report.thresholds as unknown as Record<string, unknown>,
      checks: report.checks,
      failedChecks: report.failedChecks,
      missingEvidence: report.missingEvidence,
      dimensions: report.dimensions as unknown as Record<string, unknown>,
      explanation: report.explanation,
      reviewerStatus: report.reviewerStatus
    });
    return { ...report, id: saved?.id ?? null };
  }

  @Get("quality-summary")
  async qualitySummary() {
    const [decisions, shadowSummary] = await Promise.all([
      listPromotionDecisionsDb(50),
      listResearchValidationRunsDb(undefined, 50)
    ]);
    return {
      tradingExecution: false,
      strategiesApproved: 0,
      strategiesEnabled: 0,
      qualificationSummary: "0/6 original technical strategies qualified; market-structure-continuation edge is an overlapping-signal artifact (PF 0.9054 when deduplicated 1-per-symbol)",
      promotionDecisions: decisions,
      validationRuns: shadowSummary
    };
  }

  @Get("strategy-comparison")
  async strategyComparison() {
    const runs = await listResearchValidationRunsDb(undefined, 100);
    return { tradingExecution: false, total: runs.length, data: runs };
  }

  @Get("drawdown-analysis")
  async drawdownAnalysis() {
    return {
      tradingExecution: false,
      strategyKey: "market-structure-continuation",
      rootCauses: [
        "Same-BOS multi-bar re-triggering (barsSinceBreak 0..6) stacking up to 275 concurrent positions",
        "Correlated stop-loss clustering (2,653 / 3,003 stops within 1h across altcoins)",
        "Negative expectancy (PF 0.8841 - 0.9623) under all non-overlapping concurrency caps"
      ],
      concurrencyScenarios: {
        unlimited: { trades: 5825, pf: 1.2751, maxDrawdownPct: 99.89, maxConcurrency: 275 },
        cap10: { trades: 822, pf: 0.8841, maxDrawdownPct: 80.83 },
        cap5: { trades: 426, pf: 0.8842, maxDrawdownPct: 58.85 },
        cap3: { trades: 260, pf: 0.8843, maxDrawdownPct: 37.16 },
        cap1: { trades: 89, pf: 0.8811, maxDrawdownPct: 15.98 },
        dedupeBosAndOnePerSymbol: { trades: 770, pf: 0.9054, maxDrawdownPct: 76.28 }
      }
    };
  }

  @Get("directional-analysis")
  async directionalAnalysis() {
    return {
      tradingExecution: false,
      strategyKey: "market-structure-continuation",
      long: { trades: 1385, profitFactor: 0.4327 },
      short: { trades: 4440, profitFactor: 1.6819 },
      conclusion: "Strong bearish-regime asymmetry in sampled window; non-overlapping portfolios remain PF < 1.0."
    };
  }

  @Get("correlation-analysis")
  async correlationAnalysis() {
    return {
      tradingExecution: false,
      stopClustering: { totalStops: 3003, within1h: 2653, within4h: 2825, within24h: 2982 },
      note: "88.3% of stop-losses occur within 1 hour of another stop-loss across correlated crypto pairs."
    };
  }

  @Get("intelligence-ablation")
  async intelligenceAblation() {
    return {
      tradingExecution: false,
      scope: "market-structure-continuation deduplicated 1-per-symbol (770 baseline trades)",
      variants: {
        A_msc_baseline: { trades: 770, pf: 0.9054, maxDrawdownPct: 76.28 },
        B_msc_regime: { trades: 572, pf: 0.8859, maxDrawdownPct: 67.44 },
        C_msc_mtf: { trades: 572, pf: 0.9276, maxDrawdownPct: 66.67 },
        E_msc_vol: { trades: 726, pf: 0.8954, maxDrawdownPct: 74.86 },
        F_msc_xmk: { trades: 742, pf: 0.9482, maxDrawdownPct: 71.5 },
        G_msc_combined: { trades: 552, pf: 0.9314, maxDrawdownPct: 63.41 },
        H_msc_combined_cap3: { trades: 212, pf: 0.7247, maxDrawdownPct: 45.87 }
      }
    };
  }

  @Get("cost-sensitivity")
  async costSensitivity() {
    return {
      tradingExecution: false,
      marketStructureContinuationUncapped: { bps10: 1.2751, bps20: 1.175, bps30: 1.0843 },
      emaTrendPullbackUncapped: { bps10: 1.0506, bps20: 0.9639, bps30: 0.8857 }
    };
  }

  @Get("walk-forward")
  async walkForward() {
    const runs = await listResearchValidationRunsDb(undefined, 50);
    return { tradingExecution: false, data: runs };
  }

  @Get("optimization-jobs")
  async optimizationJobs() {
    return {
      tradingExecution: false,
      jobs: [
        { jobId: "strategy_qualification_v1", status: "COMPLETED", datasetSha256: "bb96721fc06e6b51cd21da3c08ecaffd69cf6edac9b742efb1a6341b65719d45" },
        { jobId: "drawdown_root_cause_v1", status: "COMPLETED", datasetSha256: "bb96721fc06e6b51cd21da3c08ecaffd69cf6edac9b742efb1a6341b65719d45" }
      ]
    };
  }

  @Get("market-events")
  async listMarketEvents(@Query("instrument") instrument?: string, @Query("limit") limit?: string) {
    const parsedLimit = Math.min(200, Math.max(1, Number(limit ?? 100) || 100));
    const data = await listMarketEventsDb(instrument, parsedLimit);
    return { tradingExecution: false, total: data.length, data };
  }

  @Get("market-events/:id")
  async getMarketEvent(@Param("id") id: string) {
    const result = await getMarketEventByIdOrKeyDb(id);
    if (!result) throw new NotFoundException(`Market event ${id} not found`);
    return { tradingExecution: false, ...result };
  }

  @Get("market-event-clusters")
  async listMarketEventClusters(@Query("limit") limit?: string) {
    const parsedLimit = Math.min(200, Math.max(1, Number(limit ?? 50) || 50));
    const data = await listMarketEventClustersDb(parsedLimit);
    return { tradingExecution: false, total: data.length, data };
  }

  @Get("event-deduplication")
  async eventDeduplication() {
    const stats = await getEventDeduplicationStatsDb();
    return {
      tradingExecution: false,
      strategiesEnabled: 0,
      strategiesApproved: 0,
      ...stats
    };
  }

  @Get("signals")
  async listSignals(@Query("strategyId") strategyId?: string, @Query("limit") limit?: string) {
    const parsedLimit = Math.min(200, Math.max(1, Number(limit ?? 100) || 100));
    const data = await listStrategySignalsDb(strategyId, parsedLimit);
    return { tradingExecution: false, total: data.length, data };
  }

  @Get("signals/:id")
  async getSignal(@Param("id") id: string) {
    const result = await getStrategySignalByIdOrKeyDb(id);
    if (!result) throw new NotFoundException(`Strategy signal ${id} not found`);
    return { tradingExecution: false, ...result };
  }

  @Get("signal-rejections")
  async listSignalRejections(@Query("limit") limit?: string) {
    const parsedLimit = Math.min(200, Math.max(1, Number(limit ?? 100) || 100));
    const data = await listStrategyRejectionsDb(parsedLimit);
    return { tradingExecution: false, total: data.length, data };
  }

  @Get("reentry-analysis")
  async reentryAnalysis() {
    const [signals, rejections] = await Promise.all([listStrategySignalsDb(undefined, 200), listStrategyRejectionsDb(200)]);
    const reentryBlocked = rejections.filter((r) => r.rejectionCode === "REENTRY_COOLDOWN_ACTIVE" || r.rejectionCode === "EVENT_ALREADY_CONSUMED" || r.rejectionCode === "DUPLICATE_EVENT");
    return {
      tradingExecution: false,
      totalSignals: signals.length,
      reentryAndDuplicateRejections: reentryBlocked.length,
      byCode: reentryBlocked.reduce<Record<string, number>>((acc, r) => {
        acc[r.rejectionCode] = (acc[r.rejectionCode] ?? 0) + 1;
        return acc;
      }, {})
    };
  }

  @Get("event-replay")
  async eventReplay() {
    return {
      tradingExecution: false,
      dataset: "full_crypto_19_dataset.json",
      datasetSha256: "bb96721fc06e6b51cd21da3c08ecaffd69cf6edac9b742efb1a6341b65719d45",
      candles: 81719,
      determinismVerified: true
    };
  }

  @Get("strategy-registry")
  async strategyRegistry() {
    const dbEntries = await listStrategyRegistryDb().catch(() => []);
    const coreEntries = new StrategyEvaluationRegistry(CORE_STRATEGY_REGISTRY).list();
    return {
      tradingExecution: false,
      strategiesEnabled: 0,
      strategiesApproved: 0,
      data: dbEntries.length > 0 ? dbEntries : coreEntries
    };
  }

  @Get("correlation-diagnostics")
  async correlationDiagnostics() {
    const [clusters, activeSignals] = await Promise.all([
      listMarketEventClustersDb(20),
      listStrategySignalsDb(undefined, 100)
    ]);
    const openSignals = activeSignals
      .filter((s) => s.status === "SHADOW_CANDIDATE" || s.status === "ACTIVE" || s.status === "ELIGIBLE")
      .map((s) => ({ symbol: s.instrument, direction: s.direction as Direction }));
    const hypotheticalExposure = computeAdvisoryExposure({
      activeSignals: openSignals,
      evaluationTimestamp: Date.now()
    });
    return {
      tradingExecution: false,
      actualUserAccountExposureKnown: false,
      recentClusters: clusters,
      hypotheticalExposure
    };
  }

  @Get("signal-integrity-summary")
  async signalIntegritySummary() {
    const [stats, clusters] = await Promise.all([getEventDeduplicationStatsDb(), listMarketEventClustersDb(10)]);
    return {
      tradingExecution: false,
      strategiesEnabled: 0,
      strategiesApproved: 0,
      tonUsdtEnabled: false,
      tonUsdtAvailable: false,
      ...stats,
      recentClusterCount: clusters.length
    };
  }

  @Get("risk-summary")
  async riskSummary() {
    const [versions, assessments, diagnostics, positions] = await Promise.all([
      listRiskModelVersionsDb(),
      listRiskAssessmentsDb(20),
      listStrategyRiskDiagnosticsDb(undefined, 20),
      listHypotheticalPositionsDb(undefined, 20)
    ]);
    return {
      tradingExecution: false,
      actualUserAccountExposureKnown: false,
      strategiesEnabled: 0,
      strategiesApproved: 0,
      riskModelVersion: RISK_MODEL_VERSION,
      defaultLimits: DEFAULT_RESEARCH_RISK_LIMITS,
      persistedVersions: versions.length,
      persistedAssessments: assessments.length,
      persistedDiagnostics: diagnostics.length,
      persistedPositions: positions.length
    };
  }

  @Get("trade-outcomes")
  async tradeOutcomes(@Query("strategyId") strategyId?: string, @Query("limit") limit?: string) {
    const parsedLimit = Math.min(200, Math.max(1, Number(limit ?? 100) || 100));
    const data = await listHypotheticalPositionsDb(strategyId, parsedLimit);
    return { tradingExecution: false, actualUserAccountExposureKnown: false, total: data.length, data };
  }

  @Get("trade-excursions")
  async tradeExcursions(@Query("limit") limit?: string) {
    const parsedLimit = Math.min(200, Math.max(1, Number(limit ?? 100) || 100));
    const data = await listTradeExcursionsDb(parsedLimit);
    return { tradingExecution: false, total: data.length, data };
  }

  @Get("stop-analysis")
  async stopAnalysis() {
    const data = await listStrategyRiskDiagnosticsDb(undefined, 50);
    return { tradingExecution: false, actualUserAccountExposureKnown: false, total: data.length, data };
  }

  @Get("target-analysis")
  async targetAnalysis() {
    const data = await listStrategyRiskDiagnosticsDb(undefined, 50);
    return { tradingExecution: false, actualUserAccountExposureKnown: false, total: data.length, data };
  }

  @Get("drawdown-attribution")
  async drawdownAttribution(@Query("experimentId") experimentId?: string, @Query("limit") limit?: string) {
    const parsedLimit = Math.min(100, Math.max(1, Number(limit ?? 50) || 50));
    const [events, snapshots] = await Promise.all([
      listDrawdownEventsDb(experimentId, parsedLimit),
      listPortfolioEquitySnapshotsDb(experimentId, parsedLimit)
    ]);
    return { tradingExecution: false, actualUserAccountExposureKnown: false, drawdownEvents: events, equitySnapshots: snapshots };
  }

  @Get("portfolio-scenarios")
  async portfolioScenarios(@Query("experimentId") experimentId?: string) {
    const [snapshots, events] = await Promise.all([
      listPortfolioEquitySnapshotsDb(experimentId, 200),
      listDrawdownEventsDb(experimentId, 50)
    ]);
    return { tradingExecution: false, actualUserAccountExposureKnown: false, snapshots, drawdownEvents: events };
  }

  @Get("concurrency-analysis")
  async concurrencyAnalysis() {
    const data = await listStrategyRiskDiagnosticsDb(undefined, 50);
    return { tradingExecution: false, actualUserAccountExposureKnown: false, total: data.length, data };
  }

  @Get("correlation-risk")
  async correlationRisk() {
    const clusters = await listMarketEventClustersDb(25);
    return { tradingExecution: false, actualUserAccountExposureKnown: false, clusters };
  }

  @Get("cost-models")
  async costModels() {
    return { tradingExecution: false, models: Object.values(COST_MODELS) };
  }

  @Get("strategy-risk-comparison")
  async strategyRiskComparison() {
    const data = await listStrategyRiskDiagnosticsDb(undefined, 50);
    return { tradingExecution: false, strategiesEnabled: 0, strategiesApproved: 0, total: data.length, data };
  }

  @Get("ema-pullback-analysis")
  async emaPullbackAnalysis() {
    const data = await listStrategyRiskDiagnosticsDb("ema-trend-pullback", 20);
    return { tradingExecution: false, strategyId: "ema-trend-pullback", total: data.length, data };
  }

  @Get("range-breakout-analysis")
  async rangeBreakoutAnalysis() {
    const data = await listStrategyRiskDiagnosticsDb("range-breakout-retest", 20);
    return { tradingExecution: false, strategyId: "range-breakout-retest", total: data.length, data };
  }

  @Get("risk-experiments")
  async riskExperiments(@Query("limit") limit?: string) {
    const parsedLimit = Math.min(100, Math.max(1, Number(limit ?? 50) || 50));
    const data = await listStrategyRiskDiagnosticsDb(undefined, parsedLimit);
    return { tradingExecution: false, total: data.length, data };
  }

  @Get("risk-model-versions")
  async riskModelVersions() {
    const data = await listRiskModelVersionsDb();
    return { tradingExecution: false, activeVersion: RISK_MODEL_VERSION, total: data.length, data };
  }

  @Get("regime-summary")
  async regimeSummary() {
    const [observations, transitions, evaluations] = await Promise.all([
      listMarketRegimeObservationsDb(undefined, 50),
      listMarketRegimeTransitionsDb(undefined, 50),
      listStrategyRegimeEvaluationsDb(undefined, 50)
    ]);
    return {
      tradingExecution: false,
      strategiesEnabled: 0,
      strategiesApproved: 0,
      regimeVersion: REGIME_ENGINE_V2_VERSION,
      observationCount: observations.length,
      transitionCount: transitions.length,
      evaluationCount: evaluations.length
    };
  }

  @Get("regime-history")
  async regimeHistory(@Query("instrument") instrument?: string, @Query("limit") limit?: string) {
    const parsedLimit = Math.min(200, Math.max(1, Number(limit ?? 100) || 100));
    const data = await listMarketRegimeObservationsDb(instrument, parsedLimit);
    return { tradingExecution: false, regimeVersion: REGIME_ENGINE_V2_VERSION, total: data.length, data };
  }

  @Get("regime-transitions")
  async regimeTransitions(@Query("instrument") instrument?: string, @Query("limit") limit?: string) {
    const parsedLimit = Math.min(200, Math.max(1, Number(limit ?? 100) || 100));
    const data = await listMarketRegimeTransitionsDb(instrument, parsedLimit);
    return { tradingExecution: false, regimeVersion: REGIME_ENGINE_V2_VERSION, total: data.length, data };
  }

  @Get("regime-performance")
  async regimePerformance(@Query("strategyId") strategyId?: string) {
    const data = await listStrategyRegimeEvaluationsDb(strategyId, 100);
    return { tradingExecution: false, total: data.length, data };
  }

  @Get("ema-timeframe-comparison")
  async emaTimeframeComparison() {
    const data = await listStrategyRegimeEvaluationsDb("ema-trend-pullback", 100);
    return { tradingExecution: false, strategyId: "ema-trend-pullback", total: data.length, data };
  }

  @Get("ema-directional-analysis")
  async emaDirectionalAnalysis() {
    const data = await listStrategyRegimeEvaluationsDb("ema-trend-pullback", 100);
    return { tradingExecution: false, strategyId: "ema-trend-pullback", total: data.length, data };
  }

  @Get("ema-regime-analysis")
  async emaRegimeAnalysis() {
    const data = await listStrategyRegimeEvaluationsDb("ema-trend-pullback", 100);
    return { tradingExecution: false, strategyId: "ema-trend-pullback", total: data.length, data };
  }

  @Get("strategy-regime-comparison")
  async strategyRegimeComparison() {
    const data = await listStrategyRegimeEvaluationsDb(undefined, 200);
    return { tradingExecution: false, strategiesEnabled: 0, strategiesApproved: 0, total: data.length, data };
  }

  @Get("mtf-regime-alignment")
  async mtfRegimeAlignment() {
    const data = await listSpecializationExperimentResultsDb(undefined, 100);
    return { tradingExecution: false, total: data.length, data };
  }

  @Get("specialization-experiments")
  async specializationExperiments() {
    const [experiments, results] = await Promise.all([
      listSpecializationExperimentsDb(50),
      listSpecializationExperimentResultsDb(undefined, 100)
    ]);
    return { tradingExecution: false, strategiesEnabled: 0, strategiesApproved: 0, experiments, results };
  }

  @Get("regime-shadow-summary")
  async regimeShadowSummary() {
    const [observations, signals] = await Promise.all([
      listMarketRegimeObservationsDb(undefined, 50),
      listStrategySignalsDb(undefined, 50)
    ]);
    return {
      tradingExecution: false,
      actualUserAccountExposureKnown: false,
      recentRegimeObservations: observations.length,
      recentSignals: signals.length
    };
  }

  @Get("robustness-summary")
  async robustnessSummary() {
    const [datasets, experiments, dependence, shadowReports] = await Promise.all([
      listHistoricalDatasetVersionsDb(),
      listRobustnessExperimentsDb(20),
      listDependenceAnalysisResultsDb(20),
      listForwardShadowQualificationReportsDb(10)
    ]);
    return {
      tradingExecution: false,
      actualUserAccountExposureKnown: false,
      strategiesEnabled: 0,
      strategiesApproved: 0,
      datasetVersions: datasets.length,
      experimentsCount: experiments.length,
      dependenceAnalysesCount: dependence.length,
      shadowQualificationReportsCount: shadowReports.length
    };
  }

  @Get("extended-data-coverage")
  async extendedDataCoverage() {
    const data = await listHistoricalDatasetVersionsDb();
    return { tradingExecution: false, total: data.length, data };
  }

  @Get("rolling-walk-forward")
  async rollingWalkForward(@Query("experimentId") experimentId?: string) {
    const data = await listRobustnessExperimentFoldsDb(experimentId, 100);
    return { tradingExecution: false, total: data.length, data };
  }

  @Get("dependence-analysis")
  async dependenceAnalysis() {
    const data = await listDependenceAnalysisResultsDb(50);
    return { tradingExecution: false, total: data.length, data };
  }

  @Get("ema-short-robustness")
  async emaShortRobustness() {
    const data = await listRobustnessExperimentsDb(50);
    return { tradingExecution: false, candidate: "ema-1h-short", total: data.length, data };
  }

  @Get("ema-low-volatility-robustness")
  async emaLowVolatilityRobustness() {
    const data = await listRobustnessExperimentsDb(50);
    return { tradingExecution: false, candidate: "ema-1h-low-volatility", total: data.length, data };
  }

  @Get("ema-short-low-volatility")
  async emaShortLowVolatility() {
    const data = await listRobustnessExperimentsDb(50);
    return { tradingExecution: false, hypothesisId: "HYP-EMA-1H-SHORT-LOWVOL", total: data.length, data };
  }

  @Get("ema-parameter-stability")
  async emaParameterStability() {
    const data = await listRobustnessExperimentsDb(50);
    return { tradingExecution: false, total: data.length, data };
  }

  @Get("oos-integrity")
  async oosIntegrity() {
    const data = await listRobustnessExperimentsDb(50);
    return { tradingExecution: false, total: data.length, data };
  }

  @Get("range-breakout-forward")
  async rangeBreakoutForward() {
    const data = await listForwardShadowQualificationReportsDb(20);
    return { tradingExecution: false, strategyId: "range-breakout-retest", total: data.length, data };
  }

  @Get("forward-shadow-qualification")
  async forwardShadowQualification() {
    const data = await listForwardShadowQualificationReportsDb(30);
    return { tradingExecution: false, actualUserAccountExposureKnown: false, total: data.length, data };
  }

  @Get("qualification-evidence")
  async qualificationEvidence() {
    const [experiments, shadowReports] = await Promise.all([
      listRobustnessExperimentsDb(50),
      listForwardShadowQualificationReportsDb(20)
    ]);
    return { tradingExecution: false, strategiesEnabled: 0, strategiesApproved: 0, experiments, shadowReports };
  }

  @Get("robustness-experiments")
  async robustnessExperiments() {
    const data = await listRobustnessExperimentsDb(50);
    return { tradingExecution: false, total: data.length, data };
  }

  @Get("forward-shadow/experiments")
  async listForwardShadowExperiments() {
    const data = await listForwardExperimentsDb(20);
    return { tradingExecution: false, actualUserAccountExposureKnown: false, total: data.length, data };
  }

  @Get("forward-shadow/experiments/:id")
  async getForwardShadowExperiment(@Param("id") id: string) {
    const exp = await getForwardExperimentDb(id);
    if (!exp) throw new NotFoundException(`Forward shadow experiment ${id} not found`);
    return { tradingExecution: false, actualUserAccountExposureKnown: false, experiment: exp };
  }

  @Get("forward-shadow/experiments/:id/status")
  async getForwardShadowStatus(@Param("id") id: string) {
    const exp = await getForwardExperimentDb(id);
    if (!exp) throw new NotFoundException(`Forward shadow experiment ${id} not found`);
    const signals = await listForwardSignalsDb(id, 500);
    const resolved = signals.filter((s) => s.outcomeStatus !== "PENDING_OUTCOME");
    const pending = signals.filter((s) => s.outcomeStatus === "PENDING_OUTCOME");
    const rejected = signals.filter((s) => s.decision === "REJECTED");
    return {
      tradingExecution: false,
      actualUserAccountExposureKnown: false,
      experimentId: exp.experimentId,
      state: exp.state,
      configurationHash: exp.configurationHash,
      startedAt: exp.startedAt,
      lastIngestionAt: exp.lastIngestionAt,
      lastEvaluationAt: exp.lastEvaluationAt,
      lastOutcomeAt: exp.lastOutcomeAt,
      lastReconciliationAt: exp.lastReconciliationAt,
      counts: {
        generatedSignals: signals.length,
        acceptedSignals: signals.filter((s) => s.decision === "ACCEPTED").length,
        rejectedSignals: rejected.length,
        pendingOutcomes: pending.length,
        resolvedOutcomes: resolved.length,
        ambiguousOutcomes: signals.filter((s) => s.outcomeStatus === "AMBIGUOUS").length
      }
    };
  }

  @Get("forward-shadow/experiments/:id/signals")
  async getForwardShadowSignals(@Param("id") id: string) {
    const exp = await getForwardExperimentDb(id);
    if (!exp) throw new NotFoundException(`Forward shadow experiment ${id} not found`);
    const data = await listForwardSignalsDb(id, 500);
    return { tradingExecution: false, experimentId: id, total: data.length, data };
  }

  @Get("forward-shadow/experiments/:id/rejections")
  async getForwardShadowRejections(@Param("id") id: string) {
    const exp = await getForwardExperimentDb(id);
    if (!exp) throw new NotFoundException(`Forward shadow experiment ${id} not found`);
    const signals = await listForwardSignalsDb(id, 500);
    const data = signals.filter((s) => s.decision !== "ACCEPTED");
    return { tradingExecution: false, experimentId: id, total: data.length, data };
  }

  @Get("forward-shadow/experiments/:id/outcomes")
  async getForwardShadowOutcomes(@Param("id") id: string) {
    const exp = await getForwardExperimentDb(id);
    if (!exp) throw new NotFoundException(`Forward shadow experiment ${id} not found`);
    const signals = await listForwardSignalsDb(id, 500);
    const data = signals.filter((s) => s.outcomeStatus !== "PENDING_OUTCOME");
    return { tradingExecution: false, experimentId: id, total: data.length, data };
  }

  @Get("forward-shadow/experiments/:id/performance")
  async getForwardShadowPerformance(@Param("id") id: string) {
    const exp = await getForwardExperimentDb(id);
    if (!exp) throw new NotFoundException(`Forward shadow experiment ${id} not found`);
    const signals = await listForwardSignalsDb(id, 500);
    const resolvedAccepted = signals.filter(
      (s) => s.decision === "ACCEPTED" && s.outcomeStatus !== "PENDING_OUTCOME" && s.outcomeStatus !== "AMBIGUOUS" && s.realizedNetR !== null
    );
    const rs = resolvedAccepted.map((s) => Number(s.realizedNetR));
    const wins = rs.filter((r) => r > 0).length;
    const gp = rs.filter((r) => r > 0).reduce((a, b) => a + b, 0);
    const gl = rs.filter((r) => r <= 0).reduce((a, b) => a + Math.abs(b), 0);
    const sampleSufficient = rs.length >= 30;
    const dep = analyzeTradeDependence({
      trades: resolvedAccepted.map((s) => ({
        signalKey: s.signalKey,
        eventKey: s.eventId,
        symbol: s.instrument,
        entryTimestamp: new Date(s.evaluationTimestamp).getTime(),
        netR: Number(s.realizedNetR)
      })),
      experimentsTested: 15
    });
    const seq = computeSequentialConfidenceSequence({
      netRs: rs,
      effectiveSampleSize: dep.effectiveSampleSize
    });
    return {
      tradingExecution: false,
      actualUserAccountExposureKnown: false,
      experimentId: id,
      resolvedTrades: rs.length,
      sampleSufficientForPf: sampleSufficient,
      effectiveSampleSize: dep.effectiveSampleSize,
      independentClusters: dep.uniqueClusterCount,
      sequentialConfidence: seq,
      profitFactor: sampleSufficient ? (gl === 0 ? (gp > 0 ? 999 : 0) : Number((gp / gl).toFixed(4))) : null,
      avgNetR: rs.length > 0 ? Number((rs.reduce((a, b) => a + b, 0) / rs.length).toFixed(4)) : null,
      winRatePct: rs.length > 0 ? Number(((wins / rs.length) * 100).toFixed(2)) : null
    };
  }

  @Get("forward-shadow/experiments/:id/clusters")
  async getForwardShadowClusters(@Param("id") id: string) {
    const exp = await getForwardExperimentDb(id);
    if (!exp) throw new NotFoundException(`Forward shadow experiment ${id} not found`);
    const signals = await listForwardSignalsDb(id, 500);
    const byCluster = new Map<string, { clusterId: string; count: number; symbols: string[] }>();
    for (const s of signals) {
      const cur = byCluster.get(s.clusterId) ?? { clusterId: s.clusterId, count: 0, symbols: [] };
      cur.count += 1;
      if (!cur.symbols.includes(s.instrument)) cur.symbols.push(s.instrument);
      byCluster.set(s.clusterId, cur);
    }
    const data = [...byCluster.values()];
    return { tradingExecution: false, experimentId: id, total: data.length, data };
  }

  @Get("forward-shadow/experiments/:id/regimes")
  async getForwardShadowRegimes(@Param("id") id: string) {
    const exp = await getForwardExperimentDb(id);
    if (!exp) throw new NotFoundException(`Forward shadow experiment ${id} not found`);
    const signals = await listForwardSignalsDb(id, 500);
    return {
      tradingExecution: false,
      experimentId: id,
      total: signals.length,
      data: signals.map((s) => ({
        signalKey: s.signalKey,
        instrument: s.instrument,
        regimeSnapshotId: s.regimeSnapshotId,
        transitionId: s.transitionId,
        evaluationTimestamp: s.evaluationTimestamp
      }))
    };
  }

  @Get("forward-shadow/experiments/:id/data-quality")
  async getForwardShadowDataQuality(@Param("id") id: string) {
    const exp = await getForwardExperimentDb(id);
    if (!exp) throw new NotFoundException(`Forward shadow experiment ${id} not found`);
    const signals = await listForwardSignalsDb(id, 500);
    const counts: Record<string, number> = {};
    for (const s of signals) counts[s.dataQualityState] = (counts[s.dataQualityState] ?? 0) + 1;
    return { tradingExecution: false, experimentId: id, totalSignals: signals.length, stateCounts: counts };
  }

  @Get("forward-shadow/experiments/:id/reconciliation")
  async getForwardShadowReconciliation(@Param("id") id: string) {
    const exp = await getForwardExperimentDb(id);
    if (!exp) throw new NotFoundException(`Forward shadow experiment ${id} not found`);
    const signals = await listForwardSignalsDb(id, 500);
    const discrepancies = signals.filter((s) => s.reconciliationStatus === "DISCREPANCY");
    return {
      tradingExecution: false,
      experimentId: id,
      lastReconciliationAt: exp.lastReconciliationAt,
      totalSignals: signals.length,
      reconciledCount: signals.filter((s) => s.reconciliationStatus === "RECONCILED").length,
      discrepancyCount: discrepancies.length,
      discrepancies
    };
  }

  @Get("forward-shadow/experiments/:id/audit")
  async getForwardShadowAudit(@Param("id") id: string) {
    const exp = await getForwardExperimentDb(id);
    if (!exp) throw new NotFoundException(`Forward shadow experiment ${id} not found`);
    const data = await listForwardAuditLogsDb(id, 200);
    return { tradingExecution: false, experimentId: id, total: data.length, data };
  }

  @Get("multi-strategy/specs")
  getMultiStrategySpecs() {
    return {
      tradingExecution: false,
      autoApproveAllowed: false,
      independentFromExp08: EXP08_FORWARD_EXPERIMENT_ID,
      strategies: Object.values(ALPHA_STRATEGY_SPECS)
    };
  }

  @Get("multi-strategy/validation")
  getMultiStrategyValidation() {
    const artifactPath = path.resolve(process.cwd(), "artifacts/multi-strategy-alpha/research_validation.json");
    if (!fs.existsSync(artifactPath)) {
      return { tradingExecution: false, autoApproveAllowed: false, available: false, strategyReports: {} };
    }
    const parsed = JSON.parse(fs.readFileSync(artifactPath, "utf-8"));
    return {
      tradingExecution: false,
      autoApproveAllowed: false,
      available: true,
      generatedAtUtc: parsed.generatedAtUtc,
      datasetSha256: parsed.datasetSha256,
      evaluatedSymbolBars: parsed.evaluatedSymbolBars,
      rawSignalsByStrategy: parsed.rawSignalsByStrategy,
      qualificationSummary: Object.fromEntries(
        Object.entries(parsed.strategyReports ?? {}).map(([k, v]: [string, any]) => [
          k,
          {
            status: v.qualification?.status,
            failedGates: v.qualification?.failedGates,
            overallPf: v.primary20bps?.overall?.profitFactor,
            oosPf: v.primary20bps?.untouchedOos?.profitFactor,
            maxDrawdownPct: v.primary20bps?.maxDrawdownPct,
            effectiveSampleSize: v.primary20bps?.dependence?.effectiveSampleSize
          }
        ])
      )
    };
  }

  @Get("multi-strategy/evaluate-preview")
  async getMultiStrategyEvaluatePreview(@Query("symbol") symbol = "BTCUSDT") {
    const sym = symbol.toUpperCase();
    if (sym === "TONUSDT") {
      return { tradingExecution: false, symbol: sym, disabled: true, reason: "TONUSDT_DISABLED", outcomes: [] };
    }
    const resp = await fetch(`https://fapi.binance.com/fapi/v1/klines?symbol=${sym}&interval=1h&limit=260`);
    if (!resp.ok) {
      return { tradingExecution: false, symbol: sym, error: `Binance HTTP ${resp.status}`, outcomes: [] };
    }
    const rows = (await resp.json()) as Array<Array<string | number>>;
    const now = Date.now();
    const candles = rows.map((r) => ({
      openTime: Number(r[0]),
      closeTime: Number(r[6]),
      open: Number(r[1]),
      high: Number(r[2]),
      low: Number(r[3]),
      close: Number(r[4]),
      volume: Number(r[5]),
      complete: Number(r[6]) <= now
    }));
    const outcomes = evaluateMultiStrategyAlphaAtBar({ symbol: sym, candles1h: candles });
    return {
      tradingExecution: false,
      autoApproveAllowed: false,
      note: "evidenceScore is a non-probabilistic heuristic score, not a calibrated win probability",
      symbol: sym,
      timeframe: "1h",
      outcomes: outcomes.map((o) => ({
        strategyId: o.strategyId,
        rejectionReason: o.rejectionReason,
        signal: o.signal ? { ...o.signal, outcomeStatus: "AWAITING_OUTCOME" } : null
      }))
    };
  }
}
