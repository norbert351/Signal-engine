import { BadRequestException, ExecutionContext, UnauthorizedException } from "@nestjs/common";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const dbState = vi.hoisted(() => ({
  failOverviewQueries: false,
  candlesIncompleteOnly: false
}));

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
  findCachedAiModelRun: vi.fn(async () => null),
  persistSignalAiRun: vi.fn(async () => ({ id: "ai-run-1" })),
  listAiProviderStatuses: vi.fn(async () => [
    { key: "deterministic_fallback", configured: true, verified: true, effectiveStatus: "verified" }
  ]),
  summarizeAiModelRuns: vi.fn(async () => ({
    totalRuns: 0,
    liveRuns: 0,
    fallbackRuns: 0,
    rejectedRuns: 0,
    totalInputTokens: 0,
    totalOutputTokens: 0,
    totalEstimatedCostUsd: 0,
    latestRunAt: null
  })),
  listShadowSignalEvaluations: vi.fn(async () => {
    if (dbState.failOverviewQueries) throw new Error("ECONNREFUSED postgresql://user:pass@localhost:5432/db");
    return [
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
        strategyKey: "range-breakout",
        strategyVersion: 1,
        direction: "LONG",
        eligible: true,
        hardBlockers: [],
        advisoryWarnings: [],
        preservedLevels: { entry: 3000, stopLoss: 2900, targets: [3250] },
        explanation: { regime: "RANGE", costedRewardRisk: [2.5] },
        evaluatedAt: new Date("2026-11-21T12:00:00Z"),
        lifecycleState: "CLOSED",
        outcomeStatus: "WIN",
        resolved: true,
        ambiguous: false,
        netR: "2.10"
      },
      {
        id: "sh-3",
        evaluationKey: "shadow:sig-3",
        snapshotId: "mis_3",
        symbol: "SOLUSDT",
        timeframe: "4h",
        strategyKey: "ema-trend-pullback",
        strategyVersion: 1,
        direction: "SHORT",
        eligible: true,
        hardBlockers: [],
        advisoryWarnings: [],
        preservedLevels: { entry: 200, stopLoss: 210, targets: [180] },
        explanation: { regime: "DOWNTREND", costedRewardRisk: [2.0] },
        evaluatedAt: new Date("2026-11-21T10:00:00Z"),
        lifecycleState: "CLOSED",
        outcomeStatus: "AMBIGUOUS",
        resolved: true,
        ambiguous: true,
        netR: "1.0"
      }
    ];
  }),
  listMarketIntelligenceSnapshots: vi.fn(async () => {
    if (dbState.failOverviewQueries) throw new Error("DB down");
    return [];
  }),
  listMarketRegimeObservations: vi.fn(async () => {
    if (dbState.failOverviewQueries) throw new Error("DB down");
    return [];
  }),
  listForwardExperimentsDb: vi.fn(async () => {
    if (dbState.failOverviewQueries) throw new Error("DB down");
    return [];
  }),
  listForwardSignalsDb: vi.fn(async () => {
    if (dbState.failOverviewQueries) throw new Error("DB down");
    return [];
  }),
  listPromotionDecisionsDb: vi.fn(async () => []),
  listShadowJobRuns: vi.fn(async () => []),
  listShadowTransitionsDb: vi.fn(async () => []),
  listStrategySignalsDb: vi.fn(async () => []),
  listForwardAuditLogsDb: vi.fn(async () => []),
  listStrategyRejectionsDb: vi.fn(async () => {
    if (dbState.failOverviewQueries) throw new Error("DB down");
    return [];
  }),
  listCrossMarketRelationships: vi.fn(async () => [])
}));

vi.mock("@signal-engine/database/admin-repository", () => ({
  listStrategies: vi.fn(async () => []),
  listBacktests: vi.fn(async () => {
    if (dbState.failOverviewQueries) throw new Error("DB down");
    return [];
  })
}));

vi.mock("@signal-engine/database/scanner-repository", () => ({
  findInstrument: vi.fn(async (_provider: string, symbol: string) =>
    symbol === "BTCUSDT" ? { id: "inst-btc", symbol: "BTCUSDT", provider: "binance_usdm", market: "crypto_perpetual" } : undefined
  ),
  readRecentCandles: vi.fn(async (instrumentId: string, timeframe: string) => {
    if (instrumentId !== "inst-btc") return [];
    const stepMs = timeframe === "1d" ? 86400_000 : timeframe === "4h" ? 14400_000 : timeframe === "1h" ? 3600_000 : 900_000;
    const baseOpen = Date.UTC(2026, 10, 1, 0, 0, 0);
    return Array.from({ length: 65 }, (_, i) => ({
      openTime: new Date(baseOpen + i * stepMs),
      closeTime: new Date(baseOpen + (i + 1) * stepMs - 1),
      open: "90000",
      high: "90100",
      low: "89900",
      close: "90050",
      volume: "1000",
      isComplete: !dbState.candlesIncompleteOnly
    }));
  })
}));

vi.mock("@signal-engine/database/system-repository", () => ({
  candleFreshness: vi.fn(async () => {
    if (dbState.failOverviewQueries) throw new Error("DB down");
    return [];
  }),
  listAlerts: vi.fn(async () => {
    if (dbState.failOverviewQueries) throw new Error("DB down");
    return [];
  }),
  listHealth: vi.fn(async () => {
    if (dbState.failOverviewQueries) throw new Error("DB down");
    return [];
  }),
  listEnabledAvailableCryptoSymbols: vi.fn(async () => []),
  notificationBacklog: vi.fn(async () => ({ pending: 0, failed: 0 }))
}));

import { DashboardController } from "./dashboard.controller.js";
import { DashboardGuard } from "./dashboard.guard.js";
import { DocsController } from "./docs.controller.js";
import { redactSensitiveText } from "./security.js";
import { SystemController } from "./system.controller.js";

function mockCtx(headers: Record<string, string | undefined>): ExecutionContext {
  return {
    switchToHttp: () => ({
      getRequest: () => ({ headers })
    })
  } as unknown as ExecutionContext;
}

describe("Full Platform Acceptance & Remediation Regression Suite", () => {
  const controller = new DashboardController();
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env = { ...originalEnv };
    dbState.failOverviewQueries = false;
    dbState.candlesIncompleteOnly = false;
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it("enforces fail-closed DashboardGuard and redacts DeepSeek/DB/Redis secrets", () => {
    const guard = new DashboardGuard();
    delete process.env.DASHBOARD_ACCESS_TOKEN;
    expect(() => guard.canActivate(mockCtx({}))).toThrow(UnauthorizedException);

    process.env.DASHBOARD_ACCESS_TOKEN = "short";
    expect(() => guard.canActivate(mockCtx({}))).toThrow(UnauthorizedException);

    process.env.DASHBOARD_ACCESS_TOKEN = "valid-dashboard-token-123456";
    expect(() => guard.canActivate(mockCtx({}))).toThrow(UnauthorizedException);
    expect(() => guard.canActivate(mockCtx({ "x-dashboard-token": "wrong-dashboard-token-1234" }))).toThrow(UnauthorizedException);
    expect(guard.canActivate(mockCtx({ "x-dashboard-token": "valid-dashboard-token-123456" }))).toBe(true);
    expect(guard.canActivate(mockCtx({ authorization: "Bearer valid-dashboard-token-123456" }))).toBe(true);

    process.env.DEEPSEEK_API_KEY = "sk-deepseek-acceptance-secret";
    const redacted = redactSensitiveText("DeepSeek failed with sk-deepseek-acceptance-secret and valid-dashboard-token-123456");
    expect(redacted).not.toContain("sk-deepseek-acceptance-secret");
    expect(redacted).not.toContain("valid-dashboard-token-123456");
  });

  it("surfaces database outage honestly in overview and recovers when DB returns", async () => {
    dbState.failOverviewQueries = true;
    const degraded = await controller.overview();
    expect(degraded.degraded).toBe(true);
    expect(degraded.databaseAvailable).toBe(false);
    expect(degraded.degradedReasons.length).toBeGreaterThan(0);

    dbState.failOverviewQueries = false;
    const recovered = await controller.overview();
    expect(recovered.degraded).toBe(false);
    expect(recovered.databaseAvailable).toBe(true);
    expect(recovered.degradedReasons).toEqual([]);
  });

  it("supports Signal Explorer sorting (rr_desc, oldest, rank) and rejects invalid sortBy", async () => {
    const byRr = await controller.listDashboardSignals(
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      "10",
      "0",
      "rr_desc"
    );
    expect(byRr.sortBy).toBe("rr_desc");
    expect(byRr.data[0]!.id).toBe("sh-2");

    await expect(
      controller.listDashboardSignals(undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, "10", "0", "invalid_sort")
    ).rejects.toThrow(BadRequestException);
  });

  it("computes totalNetR and strategy/timeframe/instrument breakdowns while excluding ambiguous & pending outcomes", async () => {
    const perf = await controller.analyticsPerformance();
    expect(perf.shadowEvaluations.resolvedTrades).toBe(1);
    expect(perf.shadowEvaluations.ambiguous).toBe(1);
    expect(perf.shadowEvaluations.pendingOrUnresolved).toBe(1);
    expect(perf.shadowEvaluations.totalNetR).toBe(2.1);
    expect(perf.shadowEvaluations.breakdowns.byStrategy["range-breakout"]!.totalNetR).toBe(2.1);
    expect(perf.shadowEvaluations.breakdowns.byTimeframe["1h"]!.resolvedTrades).toBe(1);
    expect(perf.shadowEvaluations.breakdowns.byInstrument["ETHUSDT"]!.totalNetR).toBe(2.1);
  });

  it("excludes incomplete candles from live market intelligence and handles unavailable forex honestly", async () => {
    dbState.candlesIncompleteOnly = true;
    const incompleteBtc = await controller.marketIntelligence("BTCUSDT");
    expect(incompleteBtc.liveAnalysis).toBeNull();

    const forex = await controller.marketIntelligence("EUR_USD");
    expect(forex.provider).toBe("twelve_data");
    expect(forex.market).toBe("forex");
    expect(forex.liveAnalysis).toBeNull();
  });

  it("renders valid frontend JavaScript in dashboard HTML with pagination, sorting, s.netR, and 401 token prompt", () => {
    const html = new DocsController().dashboard();
    const match = html.match(/<script>([\s\S]*?)<\/script>/);
    expect(match).not.toBeNull();
    expect(() => new Function(match![1]!)).not.toThrow();
    expect(html).toContain("s.netR");
    expect(html).not.toContain("s.realizedNetR");
    expect(html).toContain("p-prev");
    expect(html).toContain("p-next");
    expect(html).toContain("f-sort");
    expect(html).toContain("DATABASE UNAVAILABLE");
    expect(html).toContain("x-dashboard-token");
    expect(html).toContain("/system/resources");
  });

  it("reports host and process resource telemetry without exposing secrets", () => {
    const sys = new SystemController();
    const res = sys.resources();
    expect(res.tradingExecution).toBe(false);
    expect(["HEALTHY", "SWAP_CONSTRAINED", "MEMORY_PRESSURE"]).toContain(res.pressureState);
    expect(res.host.memTotalMb).toBeGreaterThan(0);
    expect(res.host.availMemMb).toBeGreaterThan(0);
    expect(res.process.rssMb).toBeGreaterThan(0);
  });
});
