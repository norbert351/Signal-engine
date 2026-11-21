import { BadRequestException, NotFoundException } from "@nestjs/common";
import { describe, expect, it, vi } from "vitest";

vi.mock("@signal-engine/database", () => ({
  db: {
    select: vi.fn(() => ({
      from: () => ({
        where: async () => [{ fromState: null, toState: "DETECTED" }],
        orderBy: () => ({ limit: async () => [] })
      })
    }))
  },
  researchValidationRuns: {},
  shadowSignalTransitions: { evaluationId: "evaluationId" },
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
  listForwardAuditLogsDb: vi.fn(async () => [])
}));

vi.mock("@signal-engine/database/admin-repository", () => ({
  listStrategies: vi.fn(async () => [{ key: "ema-trend-pullback", name: "EMA Trend Pullback", enabled: false, approved: false }]),
  listBacktests: vi.fn(async () => [{ id: "bt-1", status: "COMPLETED", createdAt: new Date("2026-11-20T00:00:00Z") }])
}));

vi.mock("@signal-engine/database/system-repository", () => ({
  candleFreshness: vi.fn(async () => [{ symbol: "BTCUSDT", timeframe: "4h", latestCloseTime: new Date("2026-11-21T20:00:00Z") }]),
  listAlerts: vi.fn(async () => []),
  listHealth: vi.fn(async () => [{ component: "database", status: "ok", checkedAt: new Date() }]),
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

    await expect(controller.listDashboardSignals(undefined, undefined, "INVALID")).rejects.toThrow(BadRequestException);
    await expect(controller.listDashboardSignals(undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, "500")).rejects.toThrow(BadRequestException);
  });

  it("returns grounded signal detail and throws NotFoundException for missing signal", async () => {
    const detail = await controller.getDashboardSignalDetail("sh-1");
    expect(detail.datasetType).toBe("SHADOW_EVALUATION");
    expect(detail.snapshot).toEqual({ primaryStructure: { trend: "down" } });
    await expect(controller.getDashboardSignalDetail("missing-id")).rejects.toThrow(NotFoundException);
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

    const notifs = await controller.listNotifications("20");
    expect(notifs.inAppOnly).toBe(true);
    expect(notifs.productionTelegramAlertsEnabled).toBe(false);
  });

  it("serves the 9-view institutional intelligence dashboard HTML with safety banners", () => {
    const docs = new DocsController();
    const html = docs.dashboard();
    expect(html).toContain("Signal Engine — Quantitative Intelligence Terminal");
    expect(html).toContain("tradingExecution=false");
    expect(html).toContain("autoApproveAllowed=false");
    expect(html).toContain("EXP-09-HTF-A2-BFG-SHADOW-V1");
    expect(html).toContain("EXP-08-FORWARD-SHADOW-V1");
  });
});
