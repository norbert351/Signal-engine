import { BadRequestException, NotFoundException } from "@nestjs/common";
import { describe, expect, it, vi } from "vitest";

vi.mock("@signal-engine/database", () => ({
  db: {
    select: vi.fn(() => ({
      from: () => ({
        where: async () => [{ fromState: null, toState: "DETECTED" }],
        orderBy: () => ({ limit: async () => [] }),
        then: (cb: (rows: unknown[]) => unknown) => Promise.resolve(cb([]))
      })
    }))
  },
  instruments: {},
  researchValidationRuns: {},
  shadowSignalTransitions: { evaluationId: "evaluationId" },
  listEconomicEvents: vi.fn(async () => []),
  listNewsArticles: vi.fn(async () => []),
  listShadowSignalEvaluations: vi.fn(async () => [
    {
      id: "sh-1",
      evaluationKey: "shadow:sig-1",
      snapshotId: "mis_1",
      symbol: "BTCUSDT",
      timeframe: "4h",
      strategyKey: "ema-trend-pullback",
      strategyVersion: 1,
      direction: "SHORT",
      eligible: true,
      hardBlockers: [],
      advisoryWarnings: [],
      preservedLevels: { entry: 90000, stopLoss: 92000, targets: [86000] },
      explanation: { regime: "STRONG_DOWNTREND", costedRewardRisk: [1.9] },
      evaluatedAt: new Date("2026-11-21T16:00:00Z"),
      lifecycleState: "ACTIVE",
      outcomeStatus: "PENDING",
      resolved: false,
      ambiguous: false,
      netR: null
    },
    {
      id: "sh-2",
      evaluationKey: "shadow:sig-2",
      snapshotId: "mis_2",
      symbol: "ETHUSDT",
      timeframe: "1h",
      strategyKey: "market-structure-continuation",
      strategyVersion: 1,
      direction: "LONG",
      eligible: true,
      hardBlockers: [],
      advisoryWarnings: [],
      preservedLevels: { entry: 3000, stopLoss: 2950, targets: [3100] },
      explanation: { regime: "STRONG_UPTREND", costedRewardRisk: [2.0] },
      evaluatedAt: new Date("2026-11-21T12:00:00Z"),
      lifecycleState: "CLOSED",
      outcomeStatus: "TARGET_1_HIT",
      resolved: true,
      ambiguous: false,
      netR: "1.95"
    }
  ]),
  listStrategyRejectionsDb: vi.fn(async () => [{ id: "rej-1" }]),
  listMarketIntelligenceSnapshots: vi.fn(async () => [
    { snapshotId: "mis_1", symbol: "BTCUSDT", payload: { primaryStructure: { trend: "down" } } }
  ]),
  listMarketRegimeObservations: vi.fn(async () => [
    { symbol: "BTCUSDT", timeframe: "4h", regime: "STRONG_DOWNTREND", observedAt: new Date("2026-11-21T16:00:00Z") }
  ]),
  listCrossMarketRelationships: vi.fn(async () => []),
  listMonitoringRunsDb: vi.fn(async () => [
    {
      id: "run-1",
      runKey: "mon:exp-mon-v1:2026-12-01T12:scheduled_cron",
      monitoringVersion: "exp-mon-v1",
      triggerSource: "scheduled_cron",
      overallStatus: "HEALTHY",
      experimentsChecked: 3,
      healthyCount: 3,
      reviewRequiredCount: 0,
      executedAtUtc: new Date("2026-12-01T12:00:00Z"),
      summary: { totalAcceptedSignals: 20 }
    }
  ]),
  listMonitoringDailyReportsDb: vi.fn(async () => [
    {
      id: "rep-1",
      reportDateUtc: "2026-12-01",
      monitoringVersion: "exp-mon-v1",
      overallStatus: "HEALTHY",
      reportText: "SIGNAL ENGINE DAILY EXPERIMENT REPORT",
      reportPayload: {
        reportDateUtc: "2026-12-01",
        overallStatus: "HEALTHY",
        portfolioSummary: { healthyCount: 3, reviewRequiredCount: 0, totalAcceptedSignals: 20, totalResolvedOutcomes: 19, totalUnresolvedOutcomes: 1 },
        experiments: []
      },
      createdAt: new Date("2026-12-01T12:00:00Z")
    }
  ]),
  listExperimentAssessmentsDb: vi.fn(async (expId: string) => [
    {
      id: `assess-${expId}`,
      runId: "run-1",
      experimentId: expId,
      monitoringVersion: "exp-mon-v1",
      operationalStatus: "HEALTHY_NO_SIGNALS",
      evidenceStatus: "HEALTHY_NO_SIGNALS",
      compositeScore: 95,
      uniqueObservationDays: 1,
      acceptedSignals: 0,
      rejectedSignals: 0,
      resolvedOutcomes: 0,
      unresolvedOutcomes: 0,
      dimensionsJson: { executionHealth: { score: 100, status: "PASS", reasons: [] } },
      readinessJson: { overallReadinessStatus: "INSUFFICIENT_FORWARD_SAMPLE" },
      alertsJson: [],
      assessedAtUtc: new Date("2026-12-01T12:00:00Z")
    }
  ]),
  getForwardExperimentDb: vi.fn(async () => null),
  listForwardDailySnapshotsDb: vi.fn(async () => []),
  listForwardExperimentsDb: vi.fn(async () => [
    {
      experimentId: "EXP-08-FORWARD-SHADOW-V1",
      state: "RUNNING",
      configurationHash: "b62f70677f206c08",
      startedAt: new Date("2026-11-21T08:09:40Z"),
      lastEvaluationAt: new Date("2026-11-21T20:02:11Z")
    },
    {
      experimentId: "EXP-09-HTF-A2-BFG-SHADOW-V1",
      state: "RUNNING",
      configurationHash: "f97254aabcaeb0b8",
      startedAt: new Date("2026-11-21T21:18:53Z"),
      lastEvaluationAt: new Date("2026-11-21T21:19:04Z")
    }
  ]),
  listForwardSignalsDb: vi.fn(async (expId: string) => {
    if (expId === "EXP-09-HTF-A2-BFG-SHADOW-V1") {
      return [
        {
          id: "fwd-9-1",
          signalKey: "fwd_exp09_1",
          researchExperimentId: "EXP-09-HTF-A2-BFG-SHADOW-V1",
          instrument: "SOLUSDT",
          timeframe: "4h",
          eventId: "evt-9-1",
          regimeSnapshotId: "reg_1",
          evaluationTimestamp: new Date("2026-11-22T03:59:59Z"),
          candleCloseTimestamp: new Date("2026-11-22T03:59:59Z"),
          decision: "ACCEPTED",
          entryPrice: "150",
          stopLossPrice: "155",
          targetPrice: "140",
          outcomeStatus: "PENDING_OUTCOME",
          realizedNetR: null
        }
      ];
    }
    return [];
  }),
  listPromotionDecisionsDb: vi.fn(async () => []),
  listShadowJobRuns: vi.fn(async () => []),
  listShadowTransitionsDb: vi.fn(async () => [{ fromState: null, toState: "DETECTED" }]),
  listStrategySignalsDb: vi.fn(async () => []),
  listForwardAuditLogsDb: vi.fn(async () => []),
  findCachedAiModelRun: vi.fn(async () => null),
  persistSignalAiRun: vi.fn(async (input: Record<string, unknown>) => ({ id: "ai-run-1", ...input })),
  listAiProviderStatuses: vi.fn(async () => [
    { key: "deterministic_fallback", configured: true, verified: true, effectiveStatus: "verified" },
    { key: "deepseek", configured: false, verified: false, effectiveStatus: "awaiting_credentials" }
  ]),
  summarizeAiModelRuns: vi.fn(async () => ({
    totalRuns: 2,
    liveRuns: 1,
    fallbackRuns: 1,
    rejectedRuns: 0,
    totalInputTokens: 200,
    totalOutputTokens: 150,
    totalEstimatedCostUsd: 0.000219,
    latestRunAt: "2026-11-22T03:00:00.000Z"
  }))
}));

vi.mock("@signal-engine/database/admin-repository", () => ({
  listStrategies: vi.fn(async () => [{ key: "ema-trend-pullback", name: "EMA Trend Pullback", enabled: false, approved: false }]),
  listBacktests: vi.fn(async () => [{ id: "bt-1", status: "COMPLETED", createdAt: new Date("2026-11-20T00:00:00Z") }])
}));

vi.mock("@signal-engine/database/scanner-repository", () => ({
  findInstrument: vi.fn(async (_provider: string, symbol: string) =>
    symbol === "BTCUSDT" ? { id: "inst-btc", symbol: "BTCUSDT", provider: "binance_usdm", market: "crypto_perpetual" } : undefined
  ),
  readRecentCandles: vi.fn(async (instrumentId: string, timeframe: string) => {
    if (instrumentId !== "inst-btc") return [];
    const stepMs = timeframe === "1d" ? 86400_000 : timeframe === "4h" ? 14400_000 : timeframe === "1h" ? 3600_000 : 900_000;
    const baseOpen = Date.UTC(2026, 10, 1, 0, 0, 0);
    return Array.from({ length: 65 }, (_, i) => {
      const open = 90000 + i * 50;
      return {
        openTime: new Date(baseOpen + i * stepMs),
        closeTime: new Date(baseOpen + (i + 1) * stepMs - 1),
        open: String(open),
        high: String(open + 120),
        low: String(open - 80),
        close: String(open + 40),
        volume: String(1000 + i * 10),
        isComplete: true
      };
    });
  })
}));

vi.mock("@signal-engine/database/system-repository", () => ({
  candleFreshness: vi.fn(async () => [{ symbol: "BTCUSDT", timeframe: "4h", latestCloseTime: new Date("2026-11-21T20:00:00Z") }]),
  marketDataCoverageSummary: vi.fn(async () => [
    {
      instrumentId: "inst-btc",
      provider: "binance_usdm",
      symbol: "BTCUSDT",
      market: "crypto_perpetual",
      enabled: true,
      available: true,
      pricePrecision: 2,
      verifiedAt: new Date("2026-11-21T00:00:00Z"),
      timeframe: "1h",
      latest: new Date(),
      oldest: new Date(Date.now() - 100 * 3600_000),
      candles: 101,
      incompleteCandles: 0
    },
    {
      instrumentId: "inst-ton",
      provider: "binance_usdm",
      symbol: "TONUSDT",
      market: "crypto_perpetual",
      enabled: false,
      available: false,
      pricePrecision: 4,
      verifiedAt: null,
      timeframe: "1h",
      latest: null,
      oldest: null,
      candles: 0,
      incompleteCandles: 0
    }
  ]),
  listAlerts: vi.fn(async () => []),
  listHealth: vi.fn(async () => [{ component: "database", status: "ok", checkedAt: new Date() }, { component: "provider:binance_usdm", status: "ok", details: { state: "healthy" }, checkedAt: new Date() }]),
  notificationBacklog: vi.fn(async () => ({ pending: 0, failed: 0 }))
}));

import { DashboardController } from "./dashboard.controller.js";
import { DocsController } from "./docs.controller.js";

describe("DashboardController (Read-Only Intelligence & Analytics)", () => {
  const controller = new DashboardController();

  it("returns overview with separated historical backtests, EXP-08, EXP-09, and safety invariants", async () => {
    const res = await controller.overview();
    expect(res.safety.tradingExecution).toBe(false);
    expect(res.safety.autoApproveAllowed).toBe(false);
    expect(res.safety.actualUserAccountExposureKnown).toBe(false);
    expect(res.shadowOverview.totalGenerated).toBe(2);
    expect(res.shadowOverview.rejectedSetups).toBe(1);
    expect(res.prospectiveExperiments.exp08.configurationHash).toBe("b62f70677f206c08");
    expect(res.prospectiveExperiments.exp09.configurationHash).toBe("f97254aabcaeb0b8");
    expect(res.prospectiveExperiments.exp09.totalSignals).toBe(1);
    expect(res.prospectiveExperiments.exp08.totalSignals).toBe(0);
    expect(res.historicalBacktests.totalRuns).toBe(1);
    expect(res.aiStatus).toBeDefined();
    expect(typeof res.aiStatus.deepseekConfigured).toBe("boolean");
    expect(res.aiStatus.auditSummary).toMatchObject({ totalRuns: 2, liveRuns: 1, fallbackRuns: 1 });
  });

  it("filters and paginates signals and validates direction/bounds", async () => {
    const filtered = await controller.listDashboardSignals(
      undefined,
      undefined,
      "SHORT",
      "4h",
      undefined,
      undefined,
      undefined,
      "PROSPECTIVE_SHADOW",
      undefined,
      undefined,
      undefined,
      "10",
      "0"
    );
    expect(filtered.total).toBe(1);
    expect(filtered.data[0]!.instrument).toBe("SOLUSDT");
    expect(filtered.data[0]!.evidenceRank).toBe(1);

    await expect(controller.listDashboardSignals(undefined, undefined, "INVALID")).rejects.toThrow(BadRequestException);
    await expect(controller.listDashboardSignals(undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, "500")).rejects.toThrow(BadRequestException);
  });

  it("returns grounded signal detail with deterministic AI fallback, persists audit run, and reuses cached run", async () => {
    const dbMod = await import("@signal-engine/database");
    const findCachedMock = vi.mocked(dbMod.findCachedAiModelRun);
    const persistMock = vi.mocked(dbMod.persistSignalAiRun);
    findCachedMock.mockResolvedValueOnce(null);

    const detail = await controller.getDashboardSignalDetail("sh-1");
    expect(detail.datasetType).toBe("SHADOW_EVALUATION");
    expect(detail.snapshot).toEqual({ primaryStructure: { trend: "down" } });
    expect(detail.aiExplanation).toBeDefined();
    expect(detail.aiExplanation!.explanation.usedFallback).toBe(true);
    expect(detail.aiExplanation!.explanation.providerKey).toBe("deterministic_fallback");
    expect((detail.aiExplanation as { cached?: boolean }).cached).toBe(false);
    expect(persistMock).toHaveBeenCalledTimes(1);

    findCachedMock.mockResolvedValueOnce({
      id: "cached-run-1",
      providerKey: "deepseek",
      modelName: "deepseek-chat",
      taskLayer: "layer2_reasoning",
      taskKey: "signal_explanation:sh-1",
      promptVersion: "mkt-intel-ai-v1",
      inputSnapshot: { inputSnapshotId: "snap-1:sh-1" },
      outputPayload: detail.aiExplanation!.explanation.output as unknown as Record<string, unknown>,
      validationStatus: "validated",
      validationErrors: [],
      durationMs: 180,
      inputTokens: 120,
      outputTokens: 90,
      estimatedCostUsd: "0.000131",
      errorMessage: null,
      createdAt: new Date()
    } as never);

    const cachedDetail = await controller.getDashboardSignalDetail("sh-1");
    expect((cachedDetail.aiExplanation as { cached?: boolean }).cached).toBe(true);
    expect(cachedDetail.aiExplanation!.explanation.providerKey).toBe("deepseek");
    expect(cachedDetail.aiExplanation!.explanation.output.model).toBe("deepseek-chat");
    expect(cachedDetail.aiExplanation!.explanation.output.prompt_version).toBe("mkt-intel-ai-v1");
    expect(cachedDetail.aiExplanation!.explanation.estimatedCostUsd).toBe(0.000131);
    expect(cachedDetail.aiExplanation!.preservedLevels).toEqual({ entry: 90000, stopLoss: 92000, targets: [86000] });
    expect(persistMock).toHaveBeenCalledTimes(1);

    // Concurrent requests for a different signal coalesce via singleflight and do not duplicate audit writes
    findCachedMock.mockResolvedValue(null);
    const persistBefore = persistMock.mock.calls.length;
    const [c1, c2] = await Promise.all([
      controller.getDashboardSignalDetail("sh-2"),
      controller.getDashboardSignalDetail("sh-2")
    ]);
    expect(c1.aiExplanation!.preservedLevels).toEqual({ entry: 3000, stopLoss: 2950, targets: [3100] });
    expect(c2.aiExplanation!.preservedLevels).toEqual({ entry: 3000, stopLoss: 2950, targets: [3100] });
    expect(persistMock.mock.calls.length - persistBefore).toBe(1);

    await expect(controller.getDashboardSignalDetail("missing-id")).rejects.toThrow(NotFoundException);
  });

  it("computes live market intelligence from persisted candles and blocks TONUSDT", async () => {
    const markets = await controller.liveMarkets();
    expect(markets.tradingExecution).toBe(false);
    expect(Array.isArray(markets.data)).toBe(true);
    const btcMarket = markets.data.find((d) => d.symbol === "BTCUSDT");
    expect(btcMarket?.freshness?.[0]?.latestCloseTime).not.toBeNull();

    const health = await controller.marketHealth();
    expect(health.tradingExecution).toBe(false);
    expect(health.total).toBe(2);
    expect(health.eligibleCount).toBe(1);
    const ton = health.data.find((d) => d.symbol === "TONUSDT");
    expect(ton?.eligibleForSignalGeneration).toBe(false);
    expect(ton?.enabled).toBe(false);

    const intel = await controller.marketIntelligence("BTCUSDT");
    expect(intel.tradingExecution).toBe(false);
    expect(intel.symbol).toBe("BTCUSDT");
    expect(intel.liveAnalysis).not.toBeNull();
    expect((intel.liveAnalysis as Record<string, unknown>).snapshot).toBeDefined();
    expect((intel.liveAnalysis as Record<string, unknown>).trendDiagnostics).toBeDefined();
    expect((intel.liveAnalysis as Record<string, unknown>).supportResistance).toBeDefined();
    expect(intel.aiAnalysis).toBeDefined();
    expect(intel.aiAnalysis?.usedFallback).toBe(true);

    await expect(controller.marketIntelligence("TONUSDT")).rejects.toThrow(BadRequestException);
  });

  it("excludes unresolved outcomes from performance metrics and keeps strategies disabled", async () => {
    const perf = await controller.analyticsPerformance();
    expect(perf.tradingExecution).toBe(false);
    expect(perf.shadowEvaluations.resolvedTrades).toBe(1);
    expect(perf.shadowEvaluations.pendingOrUnresolved).toBe(1);
    expect(perf.prospectiveExperiments.exp09.pendingOutcomes).toBe(1);
    expect(perf.prospectiveExperiments.exp09.resolvedTrades).toBe(0);
    expect(perf.prospectiveExperiments.exp09.netExpectancyR).toBeNull();

    const strats = await controller.listDashboardStrategies();
    expect(strats.autoApproveAllowed).toBe(false);
    expect(strats.data.every((s) => !s.enabled && !s.approved)).toBe(true);

    const risk = await controller.analyticsRisk();
    expect(risk.actualUserAccountExposureKnown).toBe(false);
    expect(risk.concurrentHypothetical.exp09Open).toBe(1);
    expect(risk.concurrentHypothetical.exp10Open).toBe(0);

    const exp10 = await controller.exp10ShadowSummary();
    expect(exp10.hypotheticalOnly).toBe(true);
    expect(exp10.tradingExecution).toBe(false);
    expect(exp10.frozenConfigHash).toBe("6c454019d7daddf2");
    expect(exp10.state).toBe("NOT_REGISTERED");

    const sq = await controller.signalQualitySummary();
    expect(sq.tradingExecution).toBe(false);
    expect(sq.calibrationPolicy).toContain("INSUFFICIENT CALIBRATION EVIDENCE");
    expect(sq.lifecycleTiers).toEqual(["RESEARCH_CANDIDATE", "DISABLED", "SHADOW", "EXPERIMENTAL", "QUALIFIED"]);

    const notifs = await controller.listNotifications("20");
    expect(notifs.inAppOnly).toBe(true);
    expect(notifs.productionTelegramAlertsEnabled).toBe(false);

    const ng = await controller.nextgenIntelligence();
    expect(ng.tradingExecution).toBe(false);
    expect(ng.hypotheticalOnly).toBe(true);
    expect(ng.actualUserAccountExposureKnown).toBe(false);
    expect(ng.autoPromotionAllowed).toBe(false);
    expect(ng.autoRetrainAllowed).toBe(false);
    expect(ng.protectedExperiments.exp10).toBe("EXP-10-SWING-1D-DONCHIAN-SHADOW-V1");

    const te = await controller.nextgenTradeEvidence();
    expect(te.tradingExecution).toBe(false);
    expect(te.hypotheticalOnly).toBe(true);
    expect(te.actualUserAccountExposureKnown).toBe(false);
    expect(te.autoPromotionAllowed).toBe(false);
    expect(te.autoRetrainAllowed).toBe(false);
    expect(te.reconstructionCoverage).toBeDefined();
    expect(te.trackAExport).toBeDefined();
    expect(te.archiveHealth).toBeDefined();
    expect(te.selective1mReconstruction).toBeDefined();
    expect(te.historicalReplayComparison).toBeDefined();
  });

  it("serves the 9-view institutional intelligence dashboard HTML with safety banners and live capabilities", () => {
    const docs = new DocsController();
    const html = docs.dashboard();
    expect(html).toContain("Signal Engine — Quantitative Intelligence Terminal");
    expect(html).toContain("tradingExecution=false");
    expect(html).toContain("autoApproveAllowed=false");
    expect(html).toContain("EXP-09-HTF-A2-BFG-SHADOW-V1");
    expect(html).toContain("EXP-08-FORWARD-SHADOW-V1");
    expect(html).toContain("/dashboard/live-markets");
    expect(html).toContain("/dashboard/market-intelligence?symbol=");
    expect(html).toContain("/nextgen/intelligence");
    expect(html).toContain("/nextgen/trade-evidence");
    expect(html).toContain("Trade Evidence");
    expect(html).toContain("Next-Gen Intelligence");
    expect(html).toContain("Edge History");
    expect(html).toContain("NO_PROVEN_EDGE");
    expect(html).toContain("15-Dimension Deterministic Reasoning Matrix");
    expect(html).toContain("svgLineChart");
    expect(html).toContain("f97254aabcaeb0b8");
    expect(html).toContain("14. Experiment Monitoring");
    expect(html).toContain("/monitoring/experiments/overview");
  });

  it("returns read-only experiment monitoring overview, daily report, and per-experiment detail", async () => {
    const ov = await controller.getExperimentMonitoringOverview();
    expect(ov.tradingExecution).toBe(false);
    expect(ov.monitoringVersion).toBe("exp-mon-v1");
    expect(ov.experiments.length).toBe(3);
    expect(ov.latestRun?.overallStatus).toBe("HEALTHY");

    const dr = await controller.getExperimentMonitoringDailyReport("5");
    expect(dr.tradingExecution).toBe(false);
    expect(dr.history.length).toBe(1);
    expect(dr.latestReport?.overallStatus).toBe("HEALTHY");

    const detail = await controller.getExperimentMonitoringDetail("EXP-10-SWING-1D-DONCHIAN-SHADOW-V1");
    expect(detail.tradingExecution).toBe(false);
    expect(detail.profile.expectedConfigHash).toBe("6c454019d7daddf2");
    expect(detail.latestAssessment).toBeDefined();

    await expect(controller.getExperimentMonitoringDetail("EXP-DOES-NOT-EXIST")).rejects.toThrow(NotFoundException);
  });
});
