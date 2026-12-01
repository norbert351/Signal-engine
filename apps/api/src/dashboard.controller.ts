import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { BadRequestException, Controller, Get, NotFoundException, Param, Query, UseGuards } from "@nestjs/common";
import { DashboardGuard } from "./dashboard.guard.js";
import {
  AiProviderRegistry,
  analyzeTradeDependence,
  buildMarketIntelligenceSnapshot,
  computeTrendDiagnostics,
  CORE_STRATEGY_REGISTRY,
  COST_MODELS,
  DEFAULT_MONITORED_EXPERIMENT_REGISTRY,
  detectMarketRegimeV2,
  EXP08_FORWARD_EXPERIMENT_ID,
  EXP08_FROZEN_CONFIG_HASH,
  EXP08_FROZEN_SPEC,
  EXP09_FORWARD_EXPERIMENT_ID,
  EXP09_FROZEN_CONFIG_HASH,
  EXP09_FROZEN_SPEC,
  EXP10_FORWARD_EXPERIMENT_ID,
  EXP10_FROZEN_CONFIG_HASH,
  EXP10_FROZEN_SPEC,
  EXPERIMENT_MONITORING_VERSION,
  explainSignalWithDeepSeek,
  HTF_HYPOTHESIS_SPECS,
  MARKET_RESEARCH_PROMPT_VERSION,
  rankSignals,
  resolveAuthoritativeQualificationStatus,
  runMarketResearchAiAnalysis,
  summarizeExp10ProspectiveAnalytics,
  supportResistance,
  type Candle,
  type MarketResearchAiResult
} from "@signal-engine/core";
import { assessTimeframeCoverageHealth, type CandleInterval } from "@signal-engine/market-data";
import {
  aiUsageRecords,
  botRuntimeState,
  db,
  findCachedAiModelRun,
  getForwardExperimentDb,
  instruments,
  listAiProviderStatuses,
  listCrossMarketRelationships,
  listEconomicEvents,
  listExperimentAssessmentsDb,
  listForwardAuditLogsDb,
  listForwardDailySnapshotsDb,
  listForwardExperimentsDb,
  listForwardSignalsDb,
  listMarketIntelligenceSnapshots,
  listMarketRegimeObservations,
  listMonitoringDailyReportsDb,
  listMonitoringRunsDb,
  listNewsArticles,
  listPromotionDecisionsDb,
  listShadowJobRuns,
  listShadowSignalEvaluations,
  listStrategyRejectionsDb,
  listStrategySignalsDb,
  notificationDeadLetters,
  notificationOutbox,
  persistSignalAiRun,
  researchValidationRuns,
  shadowSignalTransitions,
  signalGateRejections,
  signalOutputRecords,
  summarizeAiModelRuns,
  systemAlerts
} from "@signal-engine/database";
import { listBacktests, listStrategies } from "@signal-engine/database/admin-repository";
import { findInstrument, readRecentCandles } from "@signal-engine/database/scanner-repository";
import { candleFreshness, listAlerts, listHealth, marketDataCoverageSummary, notificationBacklog } from "@signal-engine/database/system-repository";
import { desc, eq } from "drizzle-orm";

type DbCandleRow = {
  openTime: Date;
  closeTime: Date;
  open: string;
  high: string;
  low: string;
  close: string;
  volume: string | null;
  isComplete: boolean;
};

function toCoreCandles(rows: DbCandleRow[]): Candle[] {
  return rows
    .filter((row) => row.isComplete)
    .map((row) => ({
      openTime: row.openTime.getTime(),
      closeTime: row.closeTime.getTime(),
      open: Number(row.open),
      high: Number(row.high),
      low: Number(row.low),
      close: Number(row.close),
      ...(row.volume === null ? {} : { volume: Number(row.volume) }),
      complete: row.isComplete
    }));
}

function parseIntBounded(raw: string | undefined, fallback: number, min: number, max: number, name: string): number {
  if (raw === undefined) return fallback;
  const val = Number(raw);
  if (!Number.isInteger(val) || val < min || val > max) {
    throw new BadRequestException(`${name} must be an integer between ${min} and ${max}`);
  }
  return val;
}

function summarizeResolvedR(rs: number[]) {
  if (rs.length === 0) {
    return {
      resolvedTrades: 0,
      totalNetR: null as number | null,
      winRatePct: null as number | null,
      profitFactor: null as number | null,
      netExpectancyR: null as number | null,
      avgWinR: null as number | null,
      avgLossR: null as number | null,
      maxDrawdownPct: null as number | null
    };
  }
  const wins = rs.filter((r) => r > 0);
  const losses = rs.filter((r) => r <= 0);
  const gp = wins.reduce((a, b) => a + b, 0);
  const gl = losses.reduce((a, b) => a + Math.abs(b), 0);
  const totalNetR = rs.reduce((a, b) => a + b, 0);
  let eq = 100;
  let peak = 100;
  let maxDd = 0;
  for (const r of rs) {
    eq *= 1 + r * 0.01;
    if (eq > peak) peak = eq;
    const dd = ((peak - eq) / peak) * 100;
    if (dd > maxDd) maxDd = dd;
  }
  return {
    resolvedTrades: rs.length,
    totalNetR: Number(totalNetR.toFixed(4)),
    winRatePct: Number(((wins.length / rs.length) * 100).toFixed(2)),
    profitFactor: gl === 0 ? (gp > 0 ? 999 : 0) : Number((gp / gl).toFixed(4)),
    netExpectancyR: Number((totalNetR / rs.length).toFixed(4)),
    avgWinR: wins.length ? Number((gp / wins.length).toFixed(4)) : null,
    avgLossR: losses.length ? Number((losses.reduce((a, b) => a + b, 0) / losses.length).toFixed(4)) : null,
    maxDrawdownPct: Number(maxDd.toFixed(2))
  };
}

@Controller()
@UseGuards(DashboardGuard)
export class DashboardController {
  private readonly inFlightExplanations = new Map<string, Promise<Awaited<ReturnType<typeof explainSignalWithDeepSeek>> & { cached?: boolean } | null>>();
  private readonly inFlightMarketResearch = new Map<string, Promise<(MarketResearchAiResult & { cached?: boolean }) | null>>();

  @Get("dashboard/overview")
  async overview() {
    const dbErrors: string[] = [];
    const safeDb = async <T>(label: string, p: Promise<T>, fallback: T): Promise<T> => {
      try {
        return await p;
      } catch {
        dbErrors.push(label);
        return fallback;
      }
    };
    const [
      shadowEvals,
      rejections,
      snapshots,
      regimes,
      experiments,
      exp08Signals,
      exp09Signals,
      exp10Signals,
      backtests,
      freshness,
      alerts,
      healthRows,
      aiAuditSummary,
      aiProviders
    ] = await Promise.all([
      safeDb("shadowEvals", listShadowSignalEvaluations(undefined, 500), []),
      safeDb("rejections", listStrategyRejectionsDb(300), []),
      safeDb("snapshots", listMarketIntelligenceSnapshots(undefined, 30), []),
      safeDb("regimes", listMarketRegimeObservations(undefined, 30), []),
      safeDb("experiments", listForwardExperimentsDb(20), []),
      safeDb("exp08Signals", listForwardSignalsDb(EXP08_FORWARD_EXPERIMENT_ID, 200), []),
      safeDb("exp09Signals", listForwardSignalsDb(EXP09_FORWARD_EXPERIMENT_ID, 200), []),
      safeDb("exp10Signals", listForwardSignalsDb(EXP10_FORWARD_EXPERIMENT_ID, 200), []),
      safeDb("backtests", listBacktests(), []),
      safeDb("freshness", Promise.resolve(candleFreshness()).then((rows) => [...rows]), []),
      safeDb("alerts", listAlerts(100, false), []),
      safeDb("healthRows", listHealth(), []),
      safeDb("aiRuns", summarizeAiModelRuns(), null),
      safeDb("aiProviders", listAiProviderStatuses(), null)
    ]);

    const byStrategy: Record<string, number> = {};
    const byInstrument: Record<string, number> = {};
    const byTimeframe: Record<string, number> = {};
    for (const s of shadowEvals) {
      byStrategy[s.strategyKey] = (byStrategy[s.strategyKey] ?? 0) + 1;
      byInstrument[s.symbol] = (byInstrument[s.symbol] ?? 0) + 1;
      byTimeframe[s.timeframe] = (byTimeframe[s.timeframe] ?? 0) + 1;
    }

    const latestRegimesBySymbol = new Map<string, { symbol: string; timeframe: string; regime: string; observedAt: Date }>();
    for (const r of regimes) {
      if (!latestRegimesBySymbol.has(r.symbol)) {
        latestRegimesBySymbol.set(r.symbol, {
          symbol: r.symbol,
          timeframe: r.timeframe,
          regime: r.regime,
          observedAt: r.observedAt
        });
      }
    }

    const summarizeExp = (expId: string, rows: Awaited<ReturnType<typeof listForwardSignalsDb>>) => {
      const exp = experiments.find((e: (typeof experiments)[number]) => e.experimentId === expId) ?? null;
      return {
        experimentId: expId,
        state: exp?.state ?? "NOT_INITIALIZED",
        configurationHash: exp?.configurationHash ?? null,
        startedAt: exp?.startedAt ?? null,
        lastEvaluationAt: exp?.lastEvaluationAt ?? null,
        totalSignals: rows.length,
        acceptedSignals: rows.filter((r: (typeof rows)[number]) => r.decision === "ACCEPTED").length,
        pendingOutcomes: rows.filter((r: (typeof rows)[number]) => r.outcomeStatus === "PENDING_OUTCOME").length,
        resolvedOutcomes: rows.filter((r: (typeof rows)[number]) => r.outcomeStatus !== "PENDING_OUTCOME" && r.outcomeStatus !== "NOT_APPLICABLE").length
      };
    };

    return {
      safety: {
        tradingExecution: false,
        autoApproveAllowed: false,
        actualUserAccountExposureKnown: false,
        tonusdtEnabled: false
      },
      aiStatus: {
        deepseekConfigured: Boolean(process.env.DEEPSEEK_API_KEY?.trim()),
        mode: process.env.DEEPSEEK_API_KEY?.trim() ? "DEEPSEEK_LIVE" : "DETERMINISTIC_FALLBACK",
        auditSummary: aiAuditSummary,
        providers: aiProviders ?? AiProviderRegistry.listProviders()
      },
      degraded: dbErrors.length > 0,
      databaseAvailable: dbErrors.length < 11,
      degradedReasons: dbErrors,
      shadowOverview: {
        totalGenerated: shadowEvals.length,
        active: shadowEvals.filter((s: (typeof shadowEvals)[number]) => s.lifecycleState === "ACTIVE").length,
        pending: shadowEvals.filter((s: (typeof shadowEvals)[number]) => s.outcomeStatus === "PENDING").length,
        resolved: shadowEvals.filter((s: (typeof shadowEvals)[number]) => s.resolved).length,
        cancelled: shadowEvals.filter((s: (typeof shadowEvals)[number]) => s.lifecycleState === "CANCELLED").length,
        expired: shadowEvals.filter((s: (typeof shadowEvals)[number]) => s.outcomeStatus === "EXPIRED").length,
        rejectedSetups: rejections.length,
        byStrategy,
        byInstrument,
        byTimeframe,
        latestSignalAt: shadowEvals[0]?.evaluatedAt ?? null
      },
      prospectiveExperiments: {
        separationNotice: "Prospective shadow observations are strictly isolated per experiment and never combined with historical backtests.",
        exp08: summarizeExp(EXP08_FORWARD_EXPERIMENT_ID, exp08Signals),
        exp09: summarizeExp(EXP09_FORWARD_EXPERIMENT_ID, exp09Signals),
        exp10: summarizeExp(EXP10_FORWARD_EXPERIMENT_ID, exp10Signals)
      },
      historicalBacktests: {
        separationNotice: "Historical backtest results are research-only and never mixed with prospective shadow metrics.",
        totalRuns: backtests.length,
        completedRuns: backtests.filter((b: (typeof backtests)[number]) => b.status === "COMPLETED").length,
        latestRunAt: backtests[0]?.createdAt ?? null
      },
      marketRegimes: [...latestRegimesBySymbol.values()].slice(0, 20),
      latestSnapshotsCount: snapshots.length,
      dataFreshness: freshness.slice(0, 30),
      openAlertsCount: alerts.length,
      systemComponents: healthRows.map((h: (typeof healthRows)[number]) => ({ component: h.component, status: h.status, checkedAt: h.checkedAt }))
    };
  }

  @Get("dashboard/signals")
  async listDashboardSignals(
    @Query("symbol") symbol?: string,
    @Query("strategy") strategy?: string,
    @Query("direction") direction?: string,
    @Query("timeframe") timeframe?: string,
    @Query("lifecycle") lifecycle?: string,
    @Query("regime") regime?: string,
    @Query("outcome") outcome?: string,
    @Query("datasetType") datasetType?: string,
    @Query("from") from?: string,
    @Query("to") to?: string,
    @Query("search") search?: string,
    @Query("limit") limitRaw?: string,
    @Query("offset") offsetRaw?: string,
    @Query("sortBy") sortBy?: string,
    @Query("includeRejected") includeRejected?: string
  ) {
    const limit = parseIntBounded(limitRaw, 50, 1, 200, "limit");
    const offset = parseIntBounded(offsetRaw, 0, 0, 10000, "offset");
    if (direction !== undefined && !["LONG", "SHORT"].includes(direction)) {
      throw new BadRequestException("direction must be LONG or SHORT");
    }
    if (sortBy !== undefined && !["newest", "oldest", "rr_desc", "rank"].includes(sortBy)) {
      throw new BadRequestException("sortBy must be newest, oldest, rr_desc, or rank");
    }
    const fromMs = from ? Date.parse(from) : null;
    const toMs = to ? Date.parse(to) : null;
    if (from && !Number.isFinite(fromMs)) throw new BadRequestException("Invalid from timestamp");
    if (to && !Number.isFinite(toMs)) throw new BadRequestException("Invalid to timestamp");

    const wantRejected = includeRejected === "true" || datasetType === "REJECTED_CANDIDATE";
    const [shadowRows, exp08Rows, exp09Rows, rejectionRows] = await Promise.all([
      listShadowSignalEvaluations(symbol, 500).catch(() => []),
      listForwardSignalsDb(EXP08_FORWARD_EXPERIMENT_ID, 200).catch(() => []),
      listForwardSignalsDb(EXP09_FORWARD_EXPERIMENT_ID, 200).catch(() => []),
      wantRejected ? listStrategyRejectionsDb(200).catch(() => []) : Promise.resolve([])
    ]);

    const normalized = [
      ...shadowRows.map((r) => {
        const levels = (r.preservedLevels ?? {}) as { entry?: number; stopLoss?: number; targets?: number[] };
        const exp = (r.explanation ?? {}) as { regime?: string; costedRewardRisk?: number[] };
        return {
          id: r.id,
          signalKey: r.evaluationKey,
          datasetType: "SHADOW_EVALUATION" as const,
          experimentId: null as string | null,
          instrument: r.symbol,
          strategy: r.strategyKey,
          direction: r.direction,
          timeframe: r.timeframe,
          entryPrice: levels.entry ?? null,
          stopLoss: levels.stopLoss ?? null,
          target1: levels.targets?.[0] ?? null,
          target2: levels.targets?.[1] ?? null,
          rewardRisk: exp.costedRewardRisk?.[0] ?? null,
          regime: exp.regime ?? "UNKNOWN",
          lifecycle: r.lifecycleState,
          outcomeStatus: r.outcomeStatus,
          netR: r.netR ? Number(r.netR) : null,
          rejectionReason: null as string | null,
          createdAt: r.evaluatedAt,
          candleTimestamp: r.evaluatedAt
        };
      }),
      ...[...exp08Rows, ...exp09Rows].map((r) => {
        const entry = Number(r.entryPrice);
        const stop = Number(r.stopLossPrice);
        const tp = Number(r.targetPrice);
        const risk = Math.abs(entry - stop);
        const rr = risk > 0 ? Number((Math.abs(tp - entry) / risk).toFixed(2)) : null;
        return {
          id: r.id,
          signalKey: r.signalKey,
          datasetType: "PROSPECTIVE_SHADOW" as const,
          experimentId: r.researchExperimentId,
          instrument: r.instrument,
          strategy: r.researchExperimentId,
          direction: r.researchExperimentId.includes("HTF-A2") ? "SHORT" : "LONG",
          timeframe: r.timeframe,
          entryPrice: entry,
          stopLoss: stop,
          target1: tp,
          target2: null as number | null,
          rewardRisk: rr,
          regime: r.regimeSnapshotId,
          lifecycle: r.decision,
          outcomeStatus: r.outcomeStatus,
          netR: r.realizedNetR !== null ? Number(r.realizedNetR) : null,
          rejectionReason: null as string | null,
          createdAt: r.evaluationTimestamp,
          candleTimestamp: r.candleCloseTimestamp
        };
      }),
      ...rejectionRows.map((r) => ({
        id: r.id,
        signalKey: r.rejectionKey,
        datasetType: "REJECTED_CANDIDATE" as const,
        experimentId: null as string | null,
        instrument: r.instrument,
        strategy: r.strategyId,
        direction: r.direction ?? "NEUTRAL",
        timeframe: r.timeframe,
        entryPrice: null as number | null,
        stopLoss: null as number | null,
        target1: null as number | null,
        target2: null as number | null,
        rewardRisk: null as number | null,
        regime: r.stage,
        lifecycle: "REJECTED",
        outcomeStatus: r.rejectionCode,
        netR: null as number | null,
        rejectionReason: r.reason,
        createdAt: r.evaluatedAt,
        candleTimestamp: r.evaluatedAt
      }))
    ].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    const q = search?.trim().toLowerCase();
    const filtered = normalized.filter((item) => {
      if (symbol && item.instrument !== symbol) return false;
      if (strategy && item.strategy !== strategy) return false;
      if (direction && item.direction !== direction) return false;
      if (timeframe && item.timeframe !== timeframe) return false;
      if (lifecycle && item.lifecycle !== lifecycle) return false;
      if (regime && !item.regime.toLowerCase().includes(regime.toLowerCase())) return false;
      if (outcome && item.outcomeStatus !== outcome) return false;
      if (datasetType && item.datasetType !== datasetType) return false;
      const ts = new Date(item.createdAt).getTime();
      if (fromMs !== null && ts < fromMs) return false;
      if (toMs !== null && ts > toMs) return false;
      if (q && !`${item.signalKey} ${item.instrument} ${item.strategy} ${item.regime}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });

    const ranked = rankSignals(
      filtered.map((item) => ({
        id: item.id,
        symbol: item.instrument,
        timeframe: item.timeframe,
        strategyKey: item.strategy,
        eligible: item.lifecycle === "ACTIVE" || item.lifecycle === "ACCEPTED" || item.lifecycle === "CLOSED",
        riskValid: item.lifecycle !== "CANCELLED" && item.lifecycle !== "REJECTED",
        strategyApproved: false,
        qualityScore: item.rewardRisk !== null ? Math.min(100, Math.round(item.rewardRisk * 30)) : 0,
        costedRewardRisk: item.rewardRisk ?? 0,
        dataQualityState: "HEALTHY"
      }))
    );
    const rankMap = new Map(ranked.map((r) => [r.id, r]));
    const enriched = filtered.map((item) => ({
      ...item,
      evidenceRank: rankMap.get(item.id)?.rank ?? null,
      rejectedFromRanking: rankMap.get(item.id)?.rejectedFromRanking ?? true
    }));

    if (sortBy === "oldest") {
      enriched.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
    } else if (sortBy === "rr_desc") {
      enriched.sort((a, b) => (b.rewardRisk ?? -1) - (a.rewardRisk ?? -1));
    } else if (sortBy === "rank") {
      enriched.sort((a, b) => (a.evidenceRank ?? 999999) - (b.evidenceRank ?? 999999));
    }

    return {
      tradingExecution: false,
      total: enriched.length,
      limit,
      offset,
      sortBy: sortBy ?? "newest",
      data: enriched.slice(offset, offset + limit)
    };
  }

  private marketHealthCache: { expiresAt: number; value: unknown } | null = null;

  @Get("dashboard/market-health")
  async marketHealth() {
    if (this.marketHealthCache && Date.now() < this.marketHealthCache.expiresAt) {
      return this.marketHealthCache.value;
    }
    const [coverageRows, healthRows] = await Promise.all([
      marketDataCoverageSummary().catch(() => []),
      listHealth().catch(() => [])
    ]);
    const now = new Date();
    const providerHealth = new Map<string, { status: string; details: Record<string, unknown> }>();
    for (const row of healthRows) {
      if (row.component.startsWith("provider:")) {
        providerHealth.set(row.component.replace("provider:", ""), {
          status: row.status,
          details: (row.details ?? {}) as Record<string, unknown>
        });
      }
    }

    const byInstrument = new Map<
      string,
      {
        symbol: string;
        market: string;
        provider: string;
        enabled: boolean;
        available: boolean;
        pricePrecision: number;
        providerStatus: "healthy" | "degraded" | "unavailable";
        providerDetails: Record<string, unknown>;
        lastSuccessfulUpdate: string | null;
        eligibleForSignalGeneration: boolean;
        mtfContextReady: boolean;
        timeframes: ReturnType<typeof assessTimeframeCoverageHealth>[];
      }
    >();

    for (const row of coverageRows) {
      const pHealth = providerHealth.get(row.provider);
      const pStatus: "healthy" | "degraded" | "unavailable" =
        pHealth?.status === "error" ? "unavailable" : pHealth?.status === "degraded" ? "degraded" : "healthy";
      const tfHealth = assessTimeframeCoverageHealth({
        symbol: row.symbol,
        provider: row.provider,
        market: row.market === "forex" ? "forex" : "crypto_perpetual",
        timeframe: row.timeframe as CandleInterval,
        enabled: row.enabled,
        available: row.available,
        pricePrecision: row.pricePrecision,
        verifiedAt: row.verifiedAt,
        latest: row.latest,
        oldest: row.oldest,
        candleCount: row.candles,
        incompleteCount: row.incompleteCandles,
        providerStatus: pStatus,
        now
      });
      const key = `${row.provider}:${row.symbol}`;
      const existing = byInstrument.get(key) ?? {
        symbol: row.symbol,
        market: row.market,
        provider: row.provider,
        enabled: row.symbol === "TONUSDT" ? false : row.enabled,
        available: row.symbol === "TONUSDT" ? false : row.available,
        pricePrecision: row.pricePrecision,
        providerStatus: pStatus,
        providerDetails: pHealth?.details ?? {},
        lastSuccessfulUpdate: null,
        eligibleForSignalGeneration: false,
        mtfContextReady: false,
        timeframes: []
      };
      existing.timeframes.push(tfHealth);
      if (
        tfHealth.latestCandleTime &&
        (!existing.lastSuccessfulUpdate || tfHealth.latestCandleTime > existing.lastSuccessfulUpdate)
      ) {
        existing.lastSuccessfulUpdate = tfHealth.latestCandleTime;
      }
      if (["15m", "1h", "4h", "1d"].includes(tfHealth.timeframe) && tfHealth.eligibleForSignalGeneration) {
        existing.eligibleForSignalGeneration = true;
      }
      const hasEntryTf = existing.timeframes.some((t) => ["15m", "1h"].includes(t.timeframe) && t.eligibleForSignalGeneration);
      const hasHtf = existing.timeframes.some((t) => ["4h", "1d"].includes(t.timeframe) && t.eligibleForSignalGeneration);
      existing.mtfContextReady = hasEntryTf && hasHtf;
      byInstrument.set(key, existing);
    }

    const instrumentsList = [...byInstrument.values()];
    const periodSeconds: Record<string, number> = { "1m": 60, "5m": 300, "15m": 900, "1h": 3600, "4h": 14400, "1d": 86400 };
    const sloViolations: Array<{ symbol: string; timeframe: string; ageSeconds: number | null; maxAllowedSeconds: number }> = [];
    let sloTotal = 0;
    let sloFresh = 0;
    for (const inst of instrumentsList) {
      if (inst.provider !== "binance_usdm" || !inst.enabled || !inst.available) continue;
      for (const tf of ["1m", "5m", "15m", "1h", "4h", "1d"]) {
        sloTotal += 1;
        const maxAllowedSeconds = (periodSeconds[tf] ?? 3600) * 2;
        const tfRow = inst.timeframes.find((t) => t.timeframe === tf);
        const age = tfRow?.dataAgeSeconds ?? null;
        if (age !== null && age <= maxAllowedSeconds) {
          sloFresh += 1;
        } else {
          sloViolations.push({ symbol: inst.symbol, timeframe: tf, ageSeconds: age, maxAllowedSeconds });
        }
      }
    }
    const result = {
      tradingExecution: false,
      checkedAt: now.toISOString(),
      total: instrumentsList.length,
      eligibleCount: instrumentsList.filter((i) => i.eligibleForSignalGeneration).length,
      freshnessSlo: {
        maxAgeMultiplier: 2,
        totalChecks: sloTotal,
        freshChecks: sloFresh,
        staleChecks: sloViolations.length,
        sloMet: sloTotal > 0 && sloViolations.length === 0,
        violations: sloViolations.slice(0, 50)
      },
      providers: Object.fromEntries(providerHealth.entries()),
      data: instrumentsList
    };
    this.marketHealthCache = { expiresAt: Date.now() + 15_000, value: result };
    return result;
  }

  @Get("dashboard/live-markets")
  async liveMarkets() {
    const [instRows, freshness] = await Promise.all([
      Promise.resolve(db.select().from(instruments)).catch(() => []),
      candleFreshness().catch(() => [])
    ]);
    const freshBySym = new Map<string, Array<{ timeframe: string; latestCloseTime: unknown }>>();
    for (const f of freshness as Array<{ symbol?: string; timeframe?: string; latest?: unknown; latestCloseTime?: unknown; latest_close_time?: unknown }>) {
      const sym = f.symbol;
      if (!sym) continue;
      if (!freshBySym.has(sym)) freshBySym.set(sym, []);
      freshBySym.get(sym)!.push({
        timeframe: f.timeframe ?? "unknown",
        latestCloseTime: f.latest ?? f.latestCloseTime ?? f.latest_close_time ?? null
      });
    }
    return {
      tradingExecution: false,
      total: instRows.length,
      data: instRows.map((inst: (typeof instRows)[number]) => ({
        symbol: inst.symbol,
        market: inst.market,
        provider: inst.provider,
        enabled: inst.symbol === "TONUSDT" ? false : inst.enabled,
        available: inst.symbol === "TONUSDT" ? false : inst.available,
        freshness: freshBySym.get(inst.symbol) ?? []
      }))
    };
  }

  @Get("dashboard/market-intelligence")
  async marketIntelligence(@Query("symbol") symbolRaw?: string) {
    const symbol = (symbolRaw ?? "BTCUSDT").toUpperCase();
    if (!/^[A-Z0-9_]{5,20}$/.test(symbol)) throw new BadRequestException("Invalid symbol");
    if (symbol === "TONUSDT") throw new BadRequestException("TONUSDT is disabled and unavailable");

    const provider = symbol.includes("_") ? "twelve_data" : "binance_usdm";
    const market = symbol.includes("_") ? ("forex" as const) : ("crypto_perpetual" as const);
    const [inst, btcInst, snapshots, news, econ] = await Promise.all([
      findInstrument(provider, symbol).catch(() => undefined),
      symbol === "BTCUSDT" ? Promise.resolve(undefined) : findInstrument("binance_usdm", "BTCUSDT").catch(() => undefined),
      listMarketIntelligenceSnapshots(symbol, 5).catch(() => []),
      listNewsArticles({ limit: 30 }).catch(() => []),
      listEconomicEvents({ limit: 10 }).catch(() => [])
    ]);

    let liveAnalysis: Record<string, unknown> | null = null;
    if (inst) {
      const [r15m, r1h, r4h, r1d, rBtc4h] = await Promise.all([
        readRecentCandles(inst.id, "15m", 150).catch(() => []),
        readRecentCandles(inst.id, "1h", 200).catch(() => []),
        readRecentCandles(inst.id, "4h", 200).catch(() => []),
        readRecentCandles(inst.id, "1d", 100).catch(() => []),
        btcInst ? readRecentCandles(btcInst.id, "4h", 150).catch(() => []) : Promise.resolve([])
      ]);
      const c15m = toCoreCandles(r15m);
      const c1h = toCoreCandles(r1h);
      const c4h = toCoreCandles(r4h);
      const c1d = toCoreCandles(r1d);
      const cBtc4h = toCoreCandles(rBtc4h);
      const primaryTf = c4h.length >= 60 ? "4h" : "1h";
      const primaryCandles = primaryTf === "4h" ? c4h : c1h;
      const latestTs = primaryCandles.at(-1)?.closeTime ?? Date.now();

      if (primaryCandles.length >= 30) {
        const snapshot = buildMarketIntelligenceSnapshot({
          symbol,
          market,
          provider,
          snapshotTimestamp: latestTs,
          primaryTimeframe: primaryTf,
          ...(cBtc4h.length >= 25 && primaryTf === "4h" ? { btcCandles: cBtc4h } : {}),
          candlesByTimeframe: {
            ...(c15m.length ? { "15m": c15m } : {}),
            ...(c1h.length ? { "1h": c1h } : {}),
            ...(c4h.length ? { "4h": c4h } : {}),
            ...(c1d.length ? { "1d": c1d } : {})
          }
        });
        const sr = supportResistance(primaryCandles, 40);
        const trendDiag = computeTrendDiagnostics(primaryCandles, 20, 50, 14);
        const btcRegime4h =
          cBtc4h.length >= 60
            ? detectMarketRegimeV2({ instrument: "BTCUSDT", timeframe: "4h", candles: cBtc4h, evaluationTimestamp: latestTs })
            : null;
        liveAnalysis = {
          primaryTimeframe: primaryTf,
          evaluatedAt: new Date(latestTs).toISOString(),
          snapshot,
          trendDiagnostics: trendDiag,
          supportResistance: sr,
          btcRegime4h
        };
      }
    }

    const relevantNews = news
      .filter((n: { affectedMarkets?: string[] | null; title?: string }) =>
        !n.affectedMarkets?.length || n.affectedMarkets.includes(symbol) || (n.title ?? "").toUpperCase().includes(symbol.replace("USDT", ""))
      )
      .slice(0, 10);

    let aiAnalysis: (MarketResearchAiResult & { cached?: boolean }) | null = null;
    if (liveAnalysis) {
      const snap = liveAnalysis.snapshot as ReturnType<typeof buildMarketIntelligenceSnapshot>;
      const sr = liveAnalysis.supportResistance as ReturnType<typeof supportResistance>;
      const primaryRegime = snap.regimeV2?.trendState ?? snap.multiTimeframe.primaryTimeframeRegime;
      const directionalBias = snap.multiTimeframe.overallDirectionalContext;
      const structuralAlignment = snap.multiTimeframe.structuralAlignment;
      const candleTimestamps = Object.fromEntries(
        Object.entries(snap.multiTimeframe.candleTimestamps).map(([k, v]) => [k, v ? new Date(v).toISOString() : null])
      );
      const fingerprint = createHash("sha256")
        .update(
          JSON.stringify({
            symbol,
            snapshotId: snap.snapshotId,
            primaryRegime,
            directionalBias,
            structuralAlignment,
            newsCount: relevantNews.length,
            promptVersion: MARKET_RESEARCH_PROMPT_VERSION
          })
        )
        .digest("hex")
        .slice(0, 12);
      const expectedSnapshotId = `${snap.snapshotId}:${MARKET_RESEARCH_PROMPT_VERSION}:${fingerprint}`;
      const taskKey = `market_research:${symbol}`;
      const flightKey = `${taskKey}:${expectedSnapshotId}`;

      const cachedRun = await findCachedAiModelRun(taskKey, expectedSnapshotId, MARKET_RESEARCH_PROMPT_VERSION).catch(() => null);
      if (cachedRun && cachedRun.outputPayload && typeof cachedRun.outputPayload === "object") {
        const rawOut = cachedRun.outputPayload as unknown as MarketResearchAiResult["output"];
        aiAnalysis = {
          cached: true,
          output: {
            ...rawOut,
            model: cachedRun.modelName || rawOut.model,
            prompt_version: cachedRun.promptVersion || rawOut.prompt_version
          },
          providerKey: cachedRun.providerKey === "deepseek" ? "deepseek" : "deterministic_fallback",
          usedFallback: cachedRun.providerKey === "deterministic_fallback",
          validationPassed: cachedRun.validationStatus !== "rejected",
          validationErrors: Array.isArray(cachedRun.validationErrors) ? cachedRun.validationErrors.map(String) : [],
          inputTokens: cachedRun.inputTokens ?? 0,
          outputTokens: cachedRun.outputTokens ?? 0,
          estimatedCostUsd: Number(cachedRun.estimatedCostUsd ?? 0),
          durationMs: cachedRun.durationMs ?? 0,
          ...(cachedRun.errorMessage ? { errorMessage: cachedRun.errorMessage } : {})
        };
      } else {
        let pending = this.inFlightMarketResearch.get(flightKey);
        if (!pending) {
          pending = (async () => {
            const fresh = await runMarketResearchAiAnalysis({
              inputSnapshotId: expectedSnapshotId,
              symbol,
              snapshotTimestampIso: String(liveAnalysis!.evaluatedAt),
              dataQualityState: snap.overallDataQualityState,
              candleTimestamps,
              primaryRegime,
              directionalBias,
              structuralAlignment,
              relevantLevels: {
                supports: sr.supports.slice(0, 4).map((s) => s.price),
                resistances: sr.resistances.slice(0, 4).map((r) => r.price)
              },
              crossMarketObservations: snap.crossMarket.map((c) => `${c.symbolA}/${c.symbolB} corr=${c.rollingCorrelationRecent ?? "n/a"}`),
              verifiedEvents: relevantNews.slice(0, 5).map((n: { title?: string; publishedAt?: Date | string; importance?: string }) => ({
                title: n.title ?? "Market item",
                publishedAtIso: n.publishedAt ? new Date(n.publishedAt).toISOString() : new Date().toISOString(),
                importance: n.importance ?? "medium"
              })),
              knowledgeCitations: [],
              contradictoryEvidence: snap.multiTimeframe.conflictingEvidence
            }).catch(() => null);
            if (!fresh) return null;

            const validationStatus = !fresh.validationPassed
              ? "rejected"
              : fresh.usedFallback
                ? "downgraded"
                : "validated";

            await persistSignalAiRun({
              providerKey: fresh.providerKey,
              modelName: fresh.output.model,
              taskLayer: "layer2_reasoning",
              taskKey,
              promptVersion: fresh.output.prompt_version,
              inputSnapshot: {
                inputSnapshotId: expectedSnapshotId,
                snapshotId: snap.snapshotId,
                fingerprint,
                symbol
              },
              outputPayload: fresh.output as unknown as Record<string, unknown>,
              validation: {
                valid: fresh.validationPassed,
                status: validationStatus,
                checksPassed: fresh.validationPassed ? ["schema_version_valid"] : [],
                checksFailed: fresh.validationErrors,
                downgraded: fresh.usedFallback,
                notes: fresh.errorMessage ?? "Market research analysis audited"
              },
              durationMs: fresh.durationMs,
              inputTokens: fresh.inputTokens,
              outputTokens: fresh.outputTokens,
              estimatedCostUsd: fresh.estimatedCostUsd,
              ...(fresh.errorMessage ? { errorMessage: fresh.errorMessage } : {})
            }).catch(() => null);

            return { ...fresh, cached: false };
          })().finally(() => {
            this.inFlightMarketResearch.delete(flightKey);
          });
          this.inFlightMarketResearch.set(flightKey, pending);
        }
        aiAnalysis = await pending;
      }
    }

    return {
      tradingExecution: false,
      symbol,
      provider,
      market,
      liveAnalysis,
      aiAnalysis,
      persistedSnapshots: snapshots,
      news: relevantNews,
      economicEvents: econ
    };
  }

  @Get("dashboard/signals/:key")
  async getDashboardSignalDetail(@Param("key") key: string) {
    const [shadowRows, exp08Rows, exp09Rows, snapshots, strategySignals] = await Promise.all([
      listShadowSignalEvaluations(undefined, 500).catch(() => []),
      listForwardSignalsDb(EXP08_FORWARD_EXPERIMENT_ID, 200).catch(() => []),
      listForwardSignalsDb(EXP09_FORWARD_EXPERIMENT_ID, 200).catch(() => []),
      listMarketIntelligenceSnapshots(undefined, 100).catch(() => []),
      listStrategySignalsDb(undefined, 200).catch(() => [])
    ]);

    const shadow = shadowRows.find((r) => r.id === key || r.evaluationKey === key);
    if (shadow) {
      const transitions = await db
        .select()
        .from(shadowSignalTransitions)
        .where(eq(shadowSignalTransitions.evaluationId, shadow.id))
        .catch(() => []);
      const snapshot = snapshots.find((s) => s.snapshotId === shadow.snapshotId) ?? null;
      const sigRecord = strategySignals.find((s) => `shadow:${s.signalKey}` === shadow.evaluationKey) ?? null;
      const baseSnapshotId = snapshot?.snapshotId ?? shadow.evaluationKey;
      const levels = (shadow.preservedLevels ?? {}) as { entry?: number; stopLoss?: number; targets?: number[] };
      const exp = (shadow.explanation ?? {}) as { regime?: string; costedRewardRisk?: number[]; mtfBias?: string; contradictorySignals?: string[] };
      const preservedLevels = {
        entry: levels.entry ?? 0,
        stopLoss: levels.stopLoss ?? 0,
        targets: [...(levels.targets ?? [])]
      };
      const snapshotFingerprint = createHash("sha256")
        .update(
          JSON.stringify({
            baseSnapshotId,
            signalId: shadow.id,
            symbol: shadow.symbol,
            timeframe: shadow.timeframe,
            direction: shadow.direction,
            strategyKey: shadow.strategyKey,
            strategyVersion: shadow.strategyVersion,
            preservedLevels,
            regime: exp.regime ?? null,
            mtfBias: exp.mtfBias ?? null,
            costedRewardRisk: exp.costedRewardRisk ?? null,
            contradictorySignals: exp.contradictorySignals ?? null,
            eventKey: sigRecord?.eventKey ?? null,
            promptVersion: MARKET_RESEARCH_PROMPT_VERSION
          })
        )
        .digest("hex")
        .slice(0, 12);
      const expectedSnapshotId = `${baseSnapshotId}:${shadow.id}:${MARKET_RESEARCH_PROMPT_VERSION}:${snapshotFingerprint}`;
      const taskKey = `signal_explanation:${shadow.id}`;
      const flightKey = `${taskKey}:${expectedSnapshotId}`;

      const cachedRun = await findCachedAiModelRun(taskKey, expectedSnapshotId, MARKET_RESEARCH_PROMPT_VERSION).catch(() => null);
      let aiExplanation: Awaited<ReturnType<typeof explainSignalWithDeepSeek>> & { cached?: boolean } | null = null;
      if (cachedRun && cachedRun.outputPayload && typeof cachedRun.outputPayload === "object") {
        const rawOutput = cachedRun.outputPayload as unknown as Awaited<ReturnType<typeof explainSignalWithDeepSeek>>["explanation"]["output"];
        aiExplanation = {
          cached: true,
          preservedLevels,
          explanation: {
            output: {
              ...rawOutput,
              model: cachedRun.modelName || rawOutput.model,
              prompt_version: cachedRun.promptVersion || rawOutput.prompt_version
            },
            providerKey: (cachedRun.providerKey === "deepseek" ? "deepseek" : "deterministic_fallback"),
            usedFallback: cachedRun.providerKey === "deterministic_fallback",
            validationPassed: cachedRun.validationStatus !== "rejected",
            validationErrors: Array.isArray(cachedRun.validationErrors) ? cachedRun.validationErrors.map(String) : [],
            inputTokens: cachedRun.inputTokens ?? 0,
            outputTokens: cachedRun.outputTokens ?? 0,
            estimatedCostUsd: Number(cachedRun.estimatedCostUsd ?? 0),
            durationMs: cachedRun.durationMs ?? 0,
            ...(cachedRun.errorMessage ? { errorMessage: cachedRun.errorMessage } : {})
          }
        };
      } else {
        let pending = this.inFlightExplanations.get(flightKey);
        if (!pending) {
          pending = (async () => {
            const fresh = await explainSignalWithDeepSeek({
              signalId: shadow.id,
              symbol: shadow.symbol,
              timeframe: shadow.timeframe,
              direction: shadow.direction as "LONG" | "SHORT",
              strategyKey: shadow.strategyKey,
              entry: preservedLevels.entry,
              stopLoss: preservedLevels.stopLoss,
              targets: preservedLevels.targets,
              rewardRisk: exp.costedRewardRisk?.[0] ?? 0,
              context: {
                inputSnapshotId: expectedSnapshotId,
                symbol: shadow.symbol,
                snapshotTimestampIso: new Date(shadow.createdAt ?? Date.now()).toISOString(),
                dataQualityState: "COMPLETED_CLOSED_CANDLE",
                candleTimestamps: { [shadow.timeframe]: new Date(shadow.createdAt ?? Date.now()).toISOString() },
                primaryRegime: exp.regime ?? "UNCERTAIN",
                directionalBias: shadow.direction,
                structuralAlignment: exp.mtfBias ?? "ALIGNED",
                relevantLevels: {
                  supports: levels.stopLoss !== undefined ? [levels.stopLoss] : [],
                  resistances: levels.targets ?? []
                },
                crossMarketObservations: [],
                verifiedEvents: [],
                knowledgeCitations: sigRecord ? [`Canonical event: ${sigRecord.eventKey}`] : [],
                contradictoryEvidence: exp.contradictorySignals ?? []
              }
            }).catch(() => null);

            if (!fresh) return null;

            const safePreservedResult = {
              ...fresh,
              preservedLevels,
              cached: false
            };

            const validationStatus = !fresh.explanation.validationPassed
              ? "rejected"
              : fresh.explanation.usedFallback
                ? "downgraded"
                : "validated";

            await persistSignalAiRun({
              providerKey: fresh.explanation.providerKey,
              modelName: fresh.explanation.output.model,
              taskLayer: "layer2_reasoning",
              taskKey,
              promptVersion: fresh.explanation.output.prompt_version,
              inputSnapshot: {
                inputSnapshotId: fresh.explanation.output.input_snapshot_id,
                baseSnapshotId,
                snapshotFingerprint,
                signalId: shadow.id,
                symbol: shadow.symbol,
                timeframe: shadow.timeframe,
                direction: shadow.direction,
                strategyKey: shadow.strategyKey
              },
              outputPayload: fresh.explanation.output as unknown as Record<string, unknown>,
              validation: {
                valid: fresh.explanation.validationPassed,
                status: validationStatus,
                checksPassed: fresh.explanation.validationPassed ? ["schema_version_valid", "levels_preserved"] : [],
                checksFailed: fresh.explanation.validationErrors,
                downgraded: fresh.explanation.usedFallback,
                notes: fresh.explanation.errorMessage ?? "Signal explanation audited"
              },
              durationMs: fresh.explanation.durationMs,
              inputTokens: fresh.explanation.inputTokens,
              outputTokens: fresh.explanation.outputTokens,
              estimatedCostUsd: fresh.explanation.estimatedCostUsd,
              ...(fresh.explanation.errorMessage ? { errorMessage: fresh.explanation.errorMessage } : {})
            }).catch(() => null);

            return safePreservedResult;
          })().finally(() => {
            this.inFlightExplanations.delete(flightKey);
          });
          this.inFlightExplanations.set(flightKey, pending);
        }
        aiExplanation = await pending;
      }
      return {
        tradingExecution: false,
        datasetType: "SHADOW_EVALUATION",
        signal: shadow,
        snapshot: snapshot?.payload ?? null,
        transitions,
        strategySignal: sigRecord,
        aiExplanation
      };
    }

    const fwd = [...exp08Rows, ...exp09Rows].find((r) => r.id === key || r.signalKey === key);
    if (fwd) {
      return {
        tradingExecution: false,
        datasetType: "PROSPECTIVE_SHADOW",
        signal: fwd,
        snapshot: null,
        transitions: [],
        strategySignal: null
      };
    }

    throw new NotFoundException(`Signal ${key} not found`);
  }

  @Get("dashboard/strategies")
  async listDashboardStrategies() {
    const [dbStrategies, promotionDecisions, experiments] = await Promise.all([
      listStrategies().catch(() => []),
      listPromotionDecisionsDb(50).catch(() => []),
      listForwardExperimentsDb(20).catch(() => [])
    ]);

    const coreList = Object.values(CORE_STRATEGY_REGISTRY).map((c) => {
      const dbMatch = dbStrategies.find((d: (typeof dbStrategies)[number]) => d.key === c.strategyId);
      const promo = promotionDecisions.find((p: (typeof promotionDecisions)[number]) => p.strategyKey === c.strategyId);
      return {
        id: c.strategyId,
        name: dbMatch?.name ?? c.strategyId,
        category: c.isResearchOnly ? "RESEARCH_ONLY" : "CORE_DETERMINISTIC",
        supportedInstruments: c.applicableInstruments,
        supportedTimeframes: c.applicableTimeframes,
        direction: "BOTH",
        version: String(c.strategyVersion),
        enabled: dbMatch?.enabled ?? false,
        approved: dbMatch?.approved ?? false,
        autoApproveAllowed: false,
        historicalValidationStatus: promo?.decision ?? "FAILED_IN_COST_AWARE_LTF",
        prospectiveValidationStatus: "NONE",
        researchMaturity: promo?.promotionState ?? "RESEARCH_ONLY",
        authoritativeEligibilityStatus: resolveAuthoritativeQualificationStatus(c.strategyId, "INSUFFICIENT_EVIDENCE"),
        riskConstraints: c.riskConstraints,
        conditions: c.requiredEventTypes
      };
    });

    const htfList = Object.values(HTF_HYPOTHESIS_SPECS).map((h) => {
      const isA2 = h.hypothesisId === "HTF-A2-TREND-PULLBACK-SHORT";
      const exp09 = experiments.find((e) => e.experimentId === EXP09_FORWARD_EXPERIMENT_ID);
      return {
        id: h.hypothesisId,
        name: h.hypothesisId,
        category: h.family,
        supportedInstruments: ["19 active crypto perpetuals (TONUSDT excluded)"],
        supportedTimeframes: [h.timeframe, h.contextTimeframe],
        direction: h.allowedDirections.join("/"),
        version: isA2 ? `${h.version} (BFG_SL_MIN15__R6 ${EXP09_FROZEN_CONFIG_HASH})` : h.version,
        enabled: false,
        approved: false,
        autoApproveAllowed: false,
        historicalValidationStatus: isA2 ? "HISTORICALLY_ROBUST_CI_INCONCLUSIVE" : h.hypothesisId === "HTF-C1-TREND-ALIGNED-SR-REV" ? "SECONDARY_CANDIDATE" : "SCREENED_FAILED_OR_DEGRADED",
        prospectiveValidationStatus: isA2 ? (exp09?.state ?? "NOT_STARTED") : "NONE",
        researchMaturity: isA2 ? "FORWARD_SHADOW_OBSERVATION" : "RESEARCH_ONLY",
        authoritativeEligibilityStatus: resolveAuthoritativeQualificationStatus(h.hypothesisId, isA2 ? "SHADOW_ONLY" : "INSUFFICIENT_EVIDENCE"),
        riskConstraints: { rrTarget: h.rrTarget, maxHoldHours: h.maxHoldHours, costModel: h.defaultCostModel },
        conditions: [h.economicRationale]
      };
    });

    return {
      tradingExecution: false,
      autoApproveAllowed: false,
      total: coreList.length + htfList.length,
      data: [...htfList, ...coreList]
    };
  }

  @Get("dashboard/strategies/:id")
  async getDashboardStrategyDetail(@Param("id") id: string) {
    const all = await this.listDashboardStrategies();
    const found = all.data.find((s) => s.id === id);
    if (!found) throw new NotFoundException(`Strategy ${id} not found`);
    const [promotionDecisions, validations] = await Promise.all([
      listPromotionDecisionsDb(50).catch(() => []),
      db.select().from(researchValidationRuns).orderBy(desc(researchValidationRuns.createdAt)).limit(30).catch(() => [])
    ]);
    return {
      tradingExecution: false,
      autoApproveAllowed: false,
      strategy: found,
      frozenSpec: id === "HTF-A2-TREND-PULLBACK-SHORT" ? EXP09_FROZEN_SPEC : null,
      frozenConfigHash: id === "HTF-A2-TREND-PULLBACK-SHORT" ? EXP09_FROZEN_CONFIG_HASH : null,
      costModelsAvailable: Object.keys(COST_MODELS),
      promotionHistory: promotionDecisions.filter((p) => p.strategyKey === id || p.candidateId.includes(id)),
      validationRuns: validations.filter((v: (typeof validations)[number]) => v.hypothesisId === id)
    };
  }

  @Get("analytics/performance")
  async analyticsPerformance() {
    const [backtests, shadowEvals, exp08Signals, exp09Signals] = await Promise.all([
      listBacktests().catch(() => []),
      listShadowSignalEvaluations(undefined, 500).catch(() => []),
      listForwardSignalsDb(EXP08_FORWARD_EXPERIMENT_ID, 500).catch(() => []),
      listForwardSignalsDb(EXP09_FORWARD_EXPERIMENT_ID, 500).catch(() => [])
    ]);

    const shadowResolved = shadowEvals.filter((s: (typeof shadowEvals)[number]) => s.resolved && !s.ambiguous && s.netR !== null);
    const shadowRs = shadowResolved.map((s: (typeof shadowResolved)[number]) => Number(s.netR));
    const groupResolved = (keyFn: (row: (typeof shadowResolved)[number]) => string) => {
      const grouped = new Map<string, number[]>();
      for (const row of shadowResolved) {
        const k = keyFn(row);
        if (!grouped.has(k)) grouped.set(k, []);
        grouped.get(k)!.push(Number(row.netR));
      }
      return Object.fromEntries([...grouped.entries()].map(([k, rs]) => [k, summarizeResolvedR(rs)]));
    };

    const summarizeForward = (expId: string, rows: Awaited<ReturnType<typeof listForwardSignalsDb>>) => {
      const resolvedClean = rows.filter(
        (r: (typeof rows)[number]) => r.decision === "ACCEPTED" && r.outcomeStatus !== "PENDING_OUTCOME" && r.outcomeStatus !== "AMBIGUOUS" && r.outcomeStatus !== "NOT_APPLICABLE" && r.realizedNetR !== null
      );
      const rs = resolvedClean.map((r: (typeof resolvedClean)[number]) => Number(r.realizedNetR));
      const dep = analyzeTradeDependence({
        trades: resolvedClean.map((r: (typeof resolvedClean)[number]) => ({
          signalKey: r.signalKey,
          eventKey: r.eventId,
          symbol: r.instrument,
          entryTimestamp: new Date(r.evaluationTimestamp).getTime(),
          netR: Number(r.realizedNetR)
        })),
        experimentsTested: 1
      });
      return {
        experimentId: expId,
        totalSignals: rows.length,
        pendingOutcomes: rows.filter((r: (typeof rows)[number]) => r.outcomeStatus === "PENDING_OUTCOME").length,
        ambiguousOutcomes: rows.filter((r: (typeof rows)[number]) => r.outcomeStatus === "AMBIGUOUS").length,
        ...summarizeResolvedR(rs),
        effectiveSampleSize: dep.effectiveSampleSize,
        clusterCi95: dep.clusterCi95
      };
    };

    return {
      tradingExecution: false,
      actualUserAccountExposureKnown: false,
      separationPolicy: "Historical backtests, shadow evaluations, EXP-08, and EXP-09 are reported strictly separately. Unresolved and ambiguous outcomes are excluded from win-rate/PF/expectancy.",
      historicalBacktests: {
        totalRuns: backtests.length,
        runs: backtests.slice(0, 25)
      },
      shadowEvaluations: {
        totalEvaluations: shadowEvals.length,
        pendingOrUnresolved: shadowEvals.filter((s: (typeof shadowEvals)[number]) => !s.resolved).length,
        ambiguous: shadowEvals.filter((s: (typeof shadowEvals)[number]) => s.ambiguous).length,
        ...summarizeResolvedR(shadowRs),
        breakdowns: {
          byStrategy: groupResolved((r) => r.strategyKey),
          byTimeframe: groupResolved((r) => r.timeframe),
          byInstrument: groupResolved((r) => r.symbol)
        }
      },
      prospectiveExperiments: {
        exp08: summarizeForward(EXP08_FORWARD_EXPERIMENT_ID, exp08Signals),
        exp09: summarizeForward(EXP09_FORWARD_EXPERIMENT_ID, exp09Signals)
      }
    };
  }

  @Get("analytics/risk")
  async analyticsRisk() {
    const [exp08Signals, exp09Signals, exp10Signals, shadowEvals] = await Promise.all([
      listForwardSignalsDb(EXP08_FORWARD_EXPERIMENT_ID, 200).catch(() => []),
      listForwardSignalsDb(EXP09_FORWARD_EXPERIMENT_ID, 200).catch(() => []),
      listForwardSignalsDb(EXP10_FORWARD_EXPERIMENT_ID, 200).catch(() => []),
      listShadowSignalEvaluations(undefined, 200).catch(() => [])
    ]);

    const openExp08 = exp08Signals.filter((s) => s.decision === "ACCEPTED" && s.outcomeStatus === "PENDING_OUTCOME");
    const openExp09 = exp09Signals.filter((s) => s.decision === "ACCEPTED" && s.outcomeStatus === "PENDING_OUTCOME");
    const openExp10 = exp10Signals.filter((s) => s.decision === "ACCEPTED" && s.outcomeStatus === "PENDING_OUTCOME");
    const openShadow = shadowEvals.filter((s) => s.lifecycleState === "ACTIVE" && s.outcomeStatus === "PENDING");

    const instrumentConcentration: Record<string, number> = {};
    for (const s of [...openExp08, ...openExp09, ...openExp10]) {
      instrumentConcentration[s.instrument] = (instrumentConcentration[s.instrument] ?? 0) + 1;
    }

    return {
      tradingExecution: false,
      actualUserAccountExposureKnown: false,
      exposureScope: "HYPOTHETICAL_SIGNAL_EXPOSURE_ONLY",
      exp08RiskSpec: EXP08_FROZEN_SPEC,
      exp09RiskSpec: EXP09_FROZEN_SPEC,
      exp10RiskSpec: EXP10_FROZEN_SPEC,
      concurrentHypothetical: {
        exp08Open: openExp08.length,
        exp09Open: openExp09.length,
        exp10Open: openExp10.length,
        shadowOpen: openShadow.length
      },
      instrumentConcentration
    };
  }

  @Get("experiments/exp10")
  async exp10ShadowSummary() {
    const [exp, signals, snapshots, auditLogs] = await Promise.all([
      getForwardExperimentDb(EXP10_FORWARD_EXPERIMENT_ID).catch(() => null),
      listForwardSignalsDb(EXP10_FORWARD_EXPERIMENT_ID, 1000).catch(() => []),
      listForwardDailySnapshotsDb(EXP10_FORWARD_EXPERIMENT_ID, 180).catch(() => []),
      listForwardAuditLogsDb(EXP10_FORWARD_EXPERIMENT_ID, 50).catch(() => [])
    ]);

    const analytics = summarizeExp10ProspectiveAnalytics(
      signals.map((s) => {
        const m = (s.metadata ?? {}) as Record<string, unknown>;
        return {
          symbol: s.instrument,
          decision: s.decision,
          outcomeStatus: s.outcomeStatus,
          grossR: typeof m.grossR === "number" ? m.grossR : null,
          netR20bps: s.realizedNetR !== null ? Number(s.realizedNetR) : null,
          netR30bps: typeof m.netR30bps === "number" ? m.netR30bps : null,
          evaluationTimestampMs: new Date(s.evaluationTimestamp).getTime()
        };
      })
    );

    return {
      hypotheticalOnly: true,
      tradingExecution: false,
      separationNotice: "Prospective EXP-10 shadow metrics are strictly hypothetical and never mixed with historical backtests.",
      experimentId: EXP10_FORWARD_EXPERIMENT_ID,
      frozenConfigHash: EXP10_FROZEN_CONFIG_HASH,
      spec: EXP10_FROZEN_SPEC,
      state: exp?.state ?? "NOT_REGISTERED",
      startedAt: exp?.startedAt ?? null,
      lastEvaluationAt: exp?.lastEvaluationAt ?? null,
      analytics,
      dailySnapshots: snapshots,
      recentAuditLogs: auditLogs
    };
  }

  @Get("signal-quality/summary")
  async signalQualitySummary() {
    const valPath = resolve(process.cwd(), "../../research/signal_quality/validation_results.json");
    const fallbackPath = resolve(process.cwd(), "research/signal_quality/validation_results.json");
    const targetPath = existsSync(valPath) ? valPath : fallbackPath;
    let validation: { evaluatedAt?: string | null; intradayResults?: unknown[]; swingResults?: unknown[] } = {
      evaluatedAt: null,
      intradayResults: [],
      swingResults: []
    };
    if (existsSync(targetPath)) {
      try {
        validation = JSON.parse(readFileSync(targetPath, "utf8")) as typeof validation;
      } catch {
        // Fallback to empty validation summary on malformed JSON
      }
    }

    return {
      tradingExecution: false,
      calibrationPolicy: "INSUFFICIENT CALIBRATION EVIDENCE unless OOS n >= 30",
      lifecycleTiers: ["RESEARCH_CANDIDATE", "DISABLED", "SHADOW", "EXPERIMENTAL", "QUALIFIED"],
      evaluatedAt: validation.evaluatedAt ?? null,
      intradayCandidates: validation.intradayResults ?? [],
      swingCandidates: validation.swingResults ?? [],
      protectedExperiments: {
        exp08: EXP08_FORWARD_EXPERIMENT_ID,
        exp09: EXP09_FORWARD_EXPERIMENT_ID,
        exp10: EXP10_FORWARD_EXPERIMENT_ID
      }
    };
  }

  @Get("nextgen/intelligence")
  async nextgenIntelligence() {
    const readJson = (rel: string): Record<string, unknown> | null => {
      const p1 = resolve(process.cwd(), "../../", rel);
      const p2 = resolve(process.cwd(), rel);
      const target = existsSync(p1) ? p1 : p2;
      if (!existsSync(target)) return null;
      try {
        return JSON.parse(readFileSync(target, "utf8")) as Record<string, unknown>;
      } catch {
        return null;
      }
    };

    const stratCompat = readJson("research/next_generation_intelligence/strategy_compatibility_report.json");
    const continuousVal = readJson("research/next_generation_intelligence/continuous_validation_report.json");
    const signalQuality = readJson("research/signal_quality/validation_results.json");

    return {
      version: "ng-intelligence-api-v1",
      tradingExecution: false,
      hypotheticalOnly: true,
      actualUserAccountExposureKnown: false,
      autoPromotionAllowed: false,
      autoRetrainAllowed: false,
      calibrationPolicy: "INSUFFICIENT CALIBRATION EVIDENCE unless OOS n >= 30",
      strategyIntelligence: stratCompat ?? {
        generatedAt: null,
        strategiesCount: 0,
        qualifiedCount: 0,
        strategies: []
      },
      continuousValidation: continuousVal ?? {
        generatedAt: null,
        totalStrategiesChecked: 0,
        severityCounts: {},
        strategies: []
      },
      signalQuality: signalQuality ?? {
        evaluatedAt: null,
        intradayResults: [],
        swingResults: []
      },
      protectedExperiments: {
        exp08: EXP08_FORWARD_EXPERIMENT_ID,
        exp09: EXP09_FORWARD_EXPERIMENT_ID,
        exp10: EXP10_FORWARD_EXPERIMENT_ID
      }
    };
  }

  @Get("nextgen/trade-evidence")
  async nextgenTradeEvidence() {
    const readJson = (rel: string): Record<string, unknown> | null => {
      const p1 = resolve(process.cwd(), "../../", rel);
      const p2 = resolve(process.cwd(), rel);
      const target = existsSync(p1) ? p1 : p2;
      if (!existsSync(target)) return null;
      try {
        return JSON.parse(readFileSync(target, "utf8")) as Record<string, unknown>;
      } catch {
        return null;
      }
    };

    const manifest = readJson("research/trade_evidence_programme/trade_evidence_manifest.json");
    const replay = readJson("research/trade_evidence_programme/equity_replay_report.json");
    const clusters = readJson("research/trade_evidence_programme/cluster_assignment_report.json");
    const stats = readJson("research/trade_evidence_programme/cluster_adjusted_statistics.json");
    const regimes = readJson("research/trade_evidence_programme/regime_statistics.json");
    const reconstructionCoverage = readJson("research/trade_evidence_completion/reconstruction_coverage.json");
    const trackAExport = readJson("research/trade_evidence_completion/track_a_intraday_export.json");
    const parityResults = readJson("research/trade_evidence_completion/parity_results.json");
    const snapshotManifest = readJson("research/evidence_reliability/snapshot_manifest.json");
    const excursionReliability = readJson("research/evidence_reliability/excursion_coverage.json");
    const performanceBenchmark = readJson("research/evidence_reliability/performance_benchmark.json");
    const archiveHealth = readJson("research/historical_data_preservation/archive_health.json");
    const selective1mReconstruction = readJson("research/historical_data_preservation/selective_1m_reconstruction.json");
    const historicalReplayComparison = readJson("research/historical_data_preservation/historical_replay_comparison.json");
    const bootstrapStressReport = readJson("research/historical_data_preservation/bootstrap_stress_report.json");
    const portfolioClassification = readJson("research/strategy_portfolio_classification/portfolio_classification.json");
    const catalogueValidation = readJson("research/strategy_intelligence_catalogue/catalogue_validation_results.json");
    const exp10IndependentReview = readJson("research/exp10_priority_review/exp10_independent_review.json");

    return {
      version: "ng-trade-evidence-api-v5",
      tradingExecution: false,
      hypotheticalOnly: true,
      actualUserAccountExposureKnown: false,
      autoPromotionAllowed: false,
      autoRetrainAllowed: false,
      manifest: manifest ?? { generatedAt: null, strategiesMaterialized: 0, totalRawTrades: 0 },
      equityReplay: replay ?? { generatedAt: null, strategies: [] },
      clusterAssignments: clusters ?? { generatedAt: null, strategies: [] },
      clusterStatistics: stats ?? { generatedAt: null, strategies: [] },
      regimeStatistics: regimes ?? { generatedAt: null, strategies: [] },
      reconstructionCoverage: reconstructionCoverage ?? {
        totalTrades: 0,
        mfeCoveragePct: 0,
        maeCoveragePct: 0,
        exitRegimeCoveragePct: 0,
        reconstructionStatusCounts: {},
        exitRegimeCounts: {}
      },
      trackAExport: trackAExport ?? { strategiesCount: 0, strategies: [] },
      parityResults: parityResults ?? null,
      snapshotManifest: snapshotManifest ?? { snapshotStatus: "LEGACY_UNFROZEN", snapshotId: null },
      excursionReliability: excursionReliability ?? {
        mfeExactPct: 0,
        mfeBoundedPct: 0,
        mfeAmbiguousPct: 0,
        maeExactPct: 0,
        maeBoundedPct: 0,
        maeAmbiguousPct: 0
      },
      performanceBenchmark: performanceBenchmark ?? null,
      archiveHealth: archiveHealth ?? { totalSnapshots: 0, verifiedSnapshots: 0, corruptSnapshots: 0, missingObjectSnapshots: 0, totalCompressedBytes: 0, compressionRatio: 0 },
      selective1mReconstruction: selective1mReconstruction ?? { selectedFor1mResolution: 0, resolvedExactVia1m: 0, oneMinCandlesExamined: 0 },
      historicalReplayComparison: historicalReplayComparison ?? { liveDatabaseConsulted: false, evaluations: [] },
      bootstrapStressReport: bootstrapStressReport ?? null,
      portfolioClassification: portfolioClassification ?? { totalStrategiesAudited: 0, countsByClassification: {}, strategies: [] },
      catalogueValidation: catalogueValidation ?? { generatedAt: null, strategies: [] },
      exp10IndependentReview: exp10IndependentReview ?? null
    };
  }

  @Get("notifications")
  async listNotifications(@Query("limit") limitRaw?: string) {
    const limit = parseIntBounded(limitRaw, 50, 1, 200, "limit");
    const [alerts, jobRuns, backlog, exp08Audit, exp09Audit] = await Promise.all([
      listAlerts(limit, true).catch(() => []),
      listShadowJobRuns(30).catch(() => []),
      notificationBacklog().catch(() => ({ pending: 0, failed: 0 })),
      listForwardAuditLogsDb(EXP08_FORWARD_EXPERIMENT_ID, 20).catch(() => []),
      listForwardAuditLogsDb(EXP09_FORWARD_EXPERIMENT_ID, 20).catch(() => [])
    ]);

    const items = [
      ...alerts.map((a: (typeof alerts)[number]) => ({
        id: a.id,
        source: a.component,
        category: a.dedupeKey,
        severity: a.severity,
        message: a.message,
        timestamp: a.lastSeenAt,
        resolved: a.resolvedAt !== null
      })),
      ...jobRuns
        .filter((j) => j.status === "FAILED" || j.status === "PARTIAL")
        .map((j) => ({
          id: j.id,
          source: "shadow-worker",
          category: `SHADOW_JOB_${j.status}`,
          severity: j.status === "FAILED" ? "high" : "medium",
          message: j.errorMessage ?? `Shadow job ${j.jobId} finished with status ${j.status}`,
          timestamp: j.finishedAt ?? j.startedAt,
          resolved: false
        })),
      ...[...exp08Audit, ...exp09Audit].map((a) => ({
        id: a.id,
        source: a.researchExperimentId,
        category: a.eventType,
        severity: a.eventType.includes("MISMATCH") || a.eventType.includes("DEGRADED") ? "high" : "info",
        message: a.reason ?? `${a.eventType}: ${a.previousState ?? "NULL"} -> ${a.newState}`,
        timestamp: a.createdAt,
        resolved: true
      }))
    ]
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
      .slice(0, limit);

    return {
      tradingExecution: false,
      inAppOnly: true,
      productionTelegramAlertsEnabled: false,
      deliveryBacklog: backlog,
      total: items.length,
      data: items
    };
  }

  @Get("dashboard/track-record")
  async trackRecord() {
    const [realSignals, exp08Signals, exp09Signals, rejections] = await Promise.all([
      db.select().from(signalOutputRecords).where(eq(signalOutputRecords.isSynthetic, false)).orderBy(signalOutputRecords.createdAt).catch(() => []),
      listForwardSignalsDb(EXP08_FORWARD_EXPERIMENT_ID, 250).catch(() => []),
      listForwardSignalsDb(EXP09_FORWARD_EXPERIMENT_ID, 250).catch(() => []),
      db.select().from(signalGateRejections).orderBy(desc(signalGateRejections.createdAt)).limit(25).catch(() => [])
    ]);
    const forwardSignals = [...exp08Signals, ...exp09Signals];

    type TierBucket = "SHADOW" | "EXPERIMENTAL" | "QUALIFIED";
    const byStrategy = new Map<
      string,
      { strategyId: string; tier: TierBucket; totalSignals: number; resolvedRs: number[]; equityCurveR: Array<{ ts: string; cumR: number }> }
    >();

    for (const s of realSignals) {
      const tier: TierBucket =
        s.strategyTier === "QUALIFIED" ? "QUALIFIED" : s.strategyTier === "EXPERIMENTAL" ? "EXPERIMENTAL" : "SHADOW";
      const key = `${tier}:${s.strategyId}`;
      const bucket = byStrategy.get(key) ?? { strategyId: s.strategyId, tier, totalSignals: 0, resolvedRs: [], equityCurveR: [] };
      bucket.totalSignals += 1;
      if (s.realizedNetR !== null) {
        const r = Number(s.realizedNetR);
        bucket.resolvedRs.push(r);
        const prev = bucket.equityCurveR.length ? bucket.equityCurveR[bucket.equityCurveR.length - 1]!.cumR : 0;
        bucket.equityCurveR.push({ ts: new Date(s.createdAt).toISOString(), cumR: Number((prev + r).toFixed(4)) });
      }
      byStrategy.set(key, bucket);
    }

    for (const f of forwardSignals) {
      if (f.decision !== "ACCEPTED") continue;
      const key = `SHADOW:${f.researchExperimentId}`;
      const bucket = byStrategy.get(key) ?? {
        strategyId: f.researchExperimentId,
        tier: "SHADOW" as const,
        totalSignals: 0,
        resolvedRs: [],
        equityCurveR: []
      };
      bucket.totalSignals += 1;
      if (f.realizedNetR !== null && f.outcomeStatus !== "PENDING_OUTCOME") {
        const r = Number(f.realizedNetR);
        bucket.resolvedRs.push(r);
        const prev = bucket.equityCurveR.length ? bucket.equityCurveR[bucket.equityCurveR.length - 1]!.cumR : 0;
        bucket.equityCurveR.push({
          ts: new Date(f.outcomeResolutionTimestamp ?? f.evaluationTimestamp).toISOString(),
          cumR: Number((prev + r).toFixed(4))
        });
      }
      byStrategy.set(key, bucket);
    }

    const entries = [...byStrategy.values()].map((b) => {
      const stats = summarizeResolvedR(b.resolvedRs);
      return {
        strategyId: b.strategyId,
        tier: b.tier,
        totalSignals: b.totalSignals,
        ...stats,
        sampleSizeWarning: stats.resolvedTrades < 30,
        equityCurveR: b.equityCurveR
      };
    });

    const todayUtc = new Date().toISOString().slice(0, 10);
    const [outboxRows, deadLetters, botStates, aiUsage] = await Promise.all([
      db.select({ status: notificationOutbox.status }).from(notificationOutbox).catch(() => []),
      db.select({ id: notificationDeadLetters.id }).from(notificationDeadLetters).catch(() => []),
      db.select().from(botRuntimeState).where(eq(botRuntimeState.key, "telegram_signal_delivery")).limit(1).catch(() => []),
      db.select({ cost: aiUsageRecords.estimatedCostUsd }).from(aiUsageRecords).where(eq(aiUsageRecords.windowDate, todayUtc)).catch(() => [])
    ]);

    const loadQualFile = (relPath: string) => {
      for (const base of [process.cwd(), resolve(process.cwd(), "../..")]) {
        const p = resolve(base, relPath);
        if (existsSync(p)) {
          try {
            const parsed = JSON.parse(readFileSync(p, "utf-8")) as { variants?: Array<Record<string, unknown>> };
            return parsed.variants ?? [];
          } catch {
            return [];
          }
        }
      }
      return [];
    };
    const qualificationRegistry = [
      ...loadQualFile("research/crypto_kb_qualification_results.json"),
      ...loadQualFile("research/crypto_kb_v2_qualification_results.json")
    ].map((v) => ({
      strategyId: v.strategyId,
      specHash: v.specHash,
      tierOutcome: v.tierOutcome ?? "DISABLED",
      trades: (v.overall as { trades?: number } | undefined)?.trades ?? 0,
      oosTrades: (v.oos as { trades?: number } | undefined)?.trades ?? 0,
      oosPf: (v.oos as { profitFactor?: number } | undefined)?.profitFactor ?? 0,
      overallPf: (v.overall as { profitFactor?: number } | undefined)?.profitFactor ?? 0,
      maxDrawdownPct: (v.overall as { maxDrawdownPct?: number } | undefined)?.maxDrawdownPct ?? 0,
      clusterCi95: (v.dependence as { clusterCi95?: [number, number] } | undefined)?.clusterCi95 ?? [0, 0],
      failReasons: (v.tierFailReasons as string[] | undefined) ?? []
    }));

    return {
      tradingExecution: false,
      syntheticExcluded: true,
      tiers: {
        SHADOW: entries.filter((e) => e.tier === "SHADOW"),
        EXPERIMENTAL: entries.filter((e) => e.tier === "EXPERIMENTAL"),
        QUALIFIED: entries.filter((e) => e.tier === "QUALIFIED")
      },
      qualificationRegistry,
      observability: {
        telegramConfigured: Boolean(process.env.TELEGRAM_BOT_TOKEN?.trim() && (process.env.TELEGRAM_CHAT_ID?.trim() || process.env.TELEGRAM_CHAT_IDS?.trim())),
        deliveryPaused: botStates[0]?.paused ?? true,
        outboxPending: outboxRows.filter((r) => r.status === "pending").length,
        outboxDeadLetters: deadLetters.length,
        aiDailySpendUsd: Number(aiUsage.reduce((s, r) => s + Number(r.cost ?? 0), 0).toFixed(4)),
        aiDailyCapUsd: Number(process.env.AI_DAILY_COST_CAP_USD ?? "1.0")
      },
      gateRejections: rejections.map((r) => ({
        id: r.id,
        signalId: r.signalId,
        strategyId: r.strategyId,
        symbol: r.symbol,
        timeframe: r.timeframe,
        direction: r.direction,
        primaryReason: r.primaryReason,
        reasonCodes: r.reasonCodes,
        isSynthetic: r.isSynthetic,
        createdAt: r.createdAt
      }))
    };
  }

  private readLatestMonitoringReportFile(): {
    reportDateUtc?: string;
    overallStatus?: string;
    portfolioSummary?: Record<string, unknown>;
    assessments?: Array<Record<string, unknown>>;
    [key: string]: unknown;
  } | null {
    const candidates = [
      resolve(process.cwd(), "research/experiment_monitoring/latest_monitoring_report.json"),
      resolve(process.cwd(), "../../research/experiment_monitoring/latest_monitoring_report.json")
    ];
    for (const filePath of candidates) {
      if (!existsSync(filePath)) continue;
      try {
        return JSON.parse(readFileSync(filePath, "utf8")) as {
          reportDateUtc?: string;
          overallStatus?: string;
          portfolioSummary?: Record<string, unknown>;
          assessments?: Array<Record<string, unknown>>;
          [key: string]: unknown;
        };
      } catch {
        return null;
      }
    }
    return null;
  }

  @Get("monitoring/experiments/overview")
  async getExperimentMonitoringOverview() {
    const [runs, reports, forwardExperiments, fileReport, ...assessmentsByExp] = await Promise.all([
      listMonitoringRunsDb(10).catch(() => []),
      listMonitoringDailyReportsDb(7).catch(() => []),
      listForwardExperimentsDb().catch(() => []),
      Promise.resolve(this.readLatestMonitoringReportFile()),
      ...DEFAULT_MONITORED_EXPERIMENT_REGISTRY.map((p) => listExperimentAssessmentsDb(p.experimentId, 10).catch(() => []))
    ]);

    return {
      tradingExecution: false,
      monitoringVersion: EXPERIMENT_MONITORING_VERSION,
      latestRun: runs[0] ?? null,
      recentRuns: runs,
      latestDailyReport: reports[0]?.reportPayload ?? fileReport ?? null,
      experiments: DEFAULT_MONITORED_EXPERIMENT_REGISTRY.map((profile, idx) => {
        const exp = forwardExperiments.find((e) => e.experimentId === profile.experimentId) ?? null;
        const assessments = assessmentsByExp[idx] ?? [];
        const fileExp = fileReport?.assessments?.find(
          (e) => (e as { experimentId?: string }).experimentId === profile.experimentId
        );
        return {
          experimentId: profile.experimentId,
          strategyId: profile.strategyId,
          expectedConfigHash: profile.expectedConfigHash,
          observedConfigHash: exp?.configurationHash ?? null,
          experimentState: exp?.state ?? "NOT_REGISTERED",
          cronExpression: profile.cronExpression,
          observationUnit: profile.observationUnit,
          minForwardObservationDaysForEval: profile.minForwardObservationDaysForEval,
          latestAssessment: assessments[0] ?? fileExp ?? null,
          historicalBaseline: profile.historicalBaseline ?? null
        };
      })
    };
  }

  @Get("monitoring/experiments/daily-report")
  async getExperimentMonitoringDailyReport(@Query("limit") limitRaw?: string) {
    const parsed = Number(limitRaw);
    const limit = Number.isFinite(parsed) ? Math.min(30, Math.max(1, Math.trunc(parsed))) : 7;
    const [reports, fileReport] = await Promise.all([
      listMonitoringDailyReportsDb(limit).catch(() => []),
      Promise.resolve(this.readLatestMonitoringReportFile())
    ]);
    return {
      tradingExecution: false,
      monitoringVersion: EXPERIMENT_MONITORING_VERSION,
      latestReport: reports[0]?.reportPayload ?? fileReport ?? null,
      history: reports
    };
  }

  @Get("monitoring/experiments/:experimentId")
  async getExperimentMonitoringDetail(@Param("experimentId") experimentId: string) {
    const profile = DEFAULT_MONITORED_EXPERIMENT_REGISTRY.find((p) => p.experimentId === experimentId);
    if (!profile) {
      throw new NotFoundException(`Monitored experiment not found: ${experimentId}`);
    }
    const [exp, assessments, snapshots, signals, fileReport] = await Promise.all([
      getForwardExperimentDb(experimentId).catch(() => null),
      listExperimentAssessmentsDb(experimentId, 60).catch(() => []),
      listForwardDailySnapshotsDb(experimentId, 90).catch(() => []),
      listForwardSignalsDb(experimentId, 200).catch(() => []),
      Promise.resolve(this.readLatestMonitoringReportFile())
    ]);
    const fileExp = fileReport?.assessments?.find(
      (e) => (e as { experimentId?: string }).experimentId === experimentId
    );
    return {
      tradingExecution: false,
      monitoringVersion: EXPERIMENT_MONITORING_VERSION,
      profile,
      experiment: exp,
      latestAssessment: assessments[0] ?? fileExp ?? null,
      assessmentHistory: assessments,
      recentSnapshots: snapshots.slice(0, 30),
      recentSignals: signals.slice(0, 50)
    };
  }
}
