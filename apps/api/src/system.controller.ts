import { BadRequestException, Body, ConflictException, Controller, Get, Param, Post, Query, UseGuards } from "@nestjs/common";
import { readFileSync, statfsSync } from "node:fs";
import os from "node:os";
import { requestBackfill, resetBackfill } from "@signal-engine/database/admin-repository";
import {
  applyRetention,
  backfillSummary,
  candleFreshness,
  listAlerts,
  listEnabledAvailableCryptoSymbols,
  listHealth,
  notificationBacklog
} from "@signal-engine/database/system-repository";
import { AdminGuard } from "./admin.guard.js";

const STALE_MS = Number(process.env.SYSTEM_STALE_SECONDS ?? "900") * 1000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const CRITICAL_COMPONENTS = ["database", "redis", "worker-heartbeats"] as const;

export function computeOverallSystemHealth(
  rows: Array<{ component: string; status: string; checkedAt: Date; details?: Record<string, unknown> }>,
  now = Date.now(),
  staleMs = STALE_MS
) {
  const components = rows.map((row) => {
    const ageMs = now - new Date(row.checkedAt).getTime();
    const isStale = ageMs > staleMs;
    const effectiveStatus = isStale ? "stale" : row.status;
    return {
      ...row,
      ageSeconds: Math.round(ageMs / 1000),
      effectiveStatus
    };
  });

  if (components.length === 0) {
    return {
      status: "degraded" as const,
      healthState: "degraded" as const,
      reason: "no_monitoring_records_yet",
      components
    };
  }

  const byComponent = new Map(components.map((row) => [row.component, row]));
  const missingCritical = CRITICAL_COMPONENTS.filter((name) => !byComponent.has(name));
  const criticalUnhealthy = CRITICAL_COMPONENTS.some((name) => {
    const row = byComponent.get(name);
    return row && (row.effectiveStatus === "error" || row.effectiveStatus === "stale");
  });
  const anyError = components.some((row) => row.effectiveStatus === "error");

  if (criticalUnhealthy) {
    return {
      status: "error" as const,
      healthState: "unhealthy" as const,
      reason: "critical_component_unhealthy_or_stale",
      components
    };
  }

  const allOk = missingCritical.length === 0 && !anyError && components.every((row) => row.effectiveStatus === "ok");
  if (allOk) {
    return {
      status: "ok" as const,
      healthState: "healthy" as const,
      components
    };
  }

  return {
    status: "degraded" as const,
    healthState: "degraded" as const,
    ...(missingCritical.length ? { missingCritical } : {}),
    components
  };
}

@Controller("system")
export class SystemController {
  @Get("health")
  async health() {
    const [rows, dbCryptoSymbols] = await Promise.all([
      listHealth(),
      typeof listEnabledAvailableCryptoSymbols === "function" ? listEnabledAvailableCryptoSymbols().catch(() => []) : Promise.resolve([])
    ]);
    const now = Date.now();
    const summary = computeOverallSystemHealth(rows, now, STALE_MS);

    const symbolHealthRows = rows.filter((r) => r.component === "config:crypto_symbols" || r.component.startsWith("config:crypto_symbols:"));
    let symbolDrift: Record<string, unknown> | null = null;
    if (symbolHealthRows.some((r) => r.status === "error")) {
      symbolDrift = { reason: "worker_symbol_sync_error", components: symbolHealthRows.filter((r) => r.status === "error").map((r) => r.component) };
    } else if (dbCryptoSymbols.length > 0 && symbolHealthRows.length > 0) {
      const dbSet = new Set(dbCryptoSymbols.map((s) => s.toUpperCase()));
      for (const row of symbolHealthRows) {
        const runtimeList = Array.isArray((row.details as { symbols?: unknown })?.symbols)
          ? ((row.details as { symbols: unknown[] }).symbols.filter((s): s is string => typeof s === "string").map((s) => s.toUpperCase()))
          : [];
        const runtimeSet = new Set(runtimeList);
        const missingInRuntime = [...dbSet].filter((s) => !runtimeSet.has(s)).sort();
        const extraInRuntime = [...runtimeSet].filter((s) => !dbSet.has(s)).sort();
        if (runtimeSet.has("TONUSDT") || missingInRuntime.length > 0 || extraInRuntime.length > 0) {
          symbolDrift = { component: row.component, dbCount: dbSet.size, runtimeCount: runtimeSet.size, missingInRuntime, extraInRuntime };
          break;
        }
      }
    }

    if (symbolDrift) {
      return {
        ...summary,
        status: "error" as const,
        healthState: "unhealthy" as const,
        reason: "crypto_symbol_drift",
        symbolDrift,
        api: "ok",
        tradingExecution: false,
        staleAfterSeconds: STALE_MS / 1000,
        checkedAt: new Date(now).toISOString()
      };
    }

    return {
      ...summary,
      api: "ok",
      tradingExecution: false,
      staleAfterSeconds: STALE_MS / 1000,
      checkedAt: new Date(now).toISOString()
    };
  }

  @Get("resources")
  resources() {
    let memTotalMb = Math.round(os.totalmem() / 1048576);
    let availMemMb = Math.round(os.freemem() / 1048576);
    let swapTotalMb = 0;
    let freeSwapMb = 0;
    try {
      const meminfo = readFileSync("/proc/meminfo", "utf8");
      const getKb = (k: string) => {
        const m = meminfo.match(new RegExp(`^${k}:\\s+(\\d+)\\s+kB`, "m"));
        return m ? Math.round(Number(m[1]) / 1024) : null;
      };
      memTotalMb = getKb("MemTotal") ?? memTotalMb;
      availMemMb = getKb("MemAvailable") ?? availMemMb;
      swapTotalMb = getKb("SwapTotal") ?? 0;
      freeSwapMb = getKb("SwapFree") ?? 0;
    } catch {
      // fallback to os.* metrics on non-Linux hosts
    }
    let psiSomeAvg10: number | null = null;
    try {
      const psi = readFileSync("/proc/pressure/memory", "utf8");
      const m = psi.match(/some avg10=([0-9.]+)/);
      if (m) psiSomeAvg10 = Number(m[1]);
    } catch {
      // ignore if PSI unavailable
    }
    let diskFreeGb: number | null = null;
    let diskTotalGb: number | null = null;
    try {
      const st = statfsSync(".");
      diskFreeGb = Number(((st.bavail * st.bsize) / 1073741824).toFixed(2));
      diskTotalGb = Number(((st.blocks * st.bsize) / 1073741824).toFixed(2));
    } catch {
      // ignore
    }
    const loadAvg = os.loadavg().map((n) => Number(n.toFixed(2)));
    const procMem = process.memoryUsage();
    const pressureState =
      availMemMb < 512 ? "MEMORY_PRESSURE" : freeSwapMb < 128 ? "SWAP_CONSTRAINED" : "HEALTHY";
    return {
      tradingExecution: false,
      checkedAt: new Date().toISOString(),
      pressureState,
      host: {
        cpus: os.cpus().length,
        loadAvg,
        memTotalMb,
        availMemMb,
        swapTotalMb,
        freeSwapMb,
        psiSomeAvg10,
        diskFreeGb,
        diskTotalGb
      },
      process: {
        nodeVersion: process.version,
        rssMb: Math.round(procMem.rss / 1048576),
        heapUsedMb: Math.round(procMem.heapUsed / 1048576),
        heapTotalMb: Math.round(procMem.heapTotal / 1048576),
        uptimeSeconds: Math.round(process.uptime())
      }
    };
  }

  @Get("alerts")
  async alerts(@Query("includeResolved") includeResolved?: string, @Query("limit") limit = "100") {
    if (includeResolved !== undefined && !["true", "false"].includes(includeResolved)) throw new BadRequestException("includeResolved must be true or false");
    const parsedLimit = Number(limit);
    if (!Number.isInteger(parsedLimit) || parsedLimit < 1 || parsedLimit > 500) throw new BadRequestException("limit must be an integer from 1 to 500");
    const data = await listAlerts(parsedLimit, includeResolved === "true");
    return { data, total: data.length };
  }

  @Get("candles")
  async candles() {
    const data = await candleFreshness();
    return { data, total: data.length };
  }

  @Get("notifications")
  async notifications() {
    return { data: await notificationBacklog() };
  }

  @Get("backfills")
  async backfills(@Query("limit") limit = "50") {
    const parsedLimit = Number(limit);
    if (!Number.isInteger(parsedLimit) || parsedLimit < 1 || parsedLimit > 500) throw new BadRequestException("limit must be an integer from 1 to 500");
    return backfillSummary(parsedLimit);
  }

  @Post("backfills")
  @UseGuards(AdminGuard)
  async createBackfill(
    @Body() body: { provider?: unknown; symbol?: unknown; timeframe?: unknown; start?: unknown; end?: unknown }
  ) {
    if (typeof body.provider !== "string" || typeof body.symbol !== "string" || typeof body.timeframe !== "string") {
      throw new BadRequestException("provider, symbol and timeframe are required");
    }
    if (!/^[A-Z0-9_]{5,20}$/.test(body.symbol)) throw new BadRequestException("Invalid symbol");
    if (typeof body.start !== "string" || typeof body.end !== "string") throw new BadRequestException("start and end ISO timestamps are required");
    const start = new Date(body.start);
    const end = new Date(body.end);
    if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) || start >= end) throw new BadRequestException("start must be before end");
    if (end.getTime() > Date.now() + 60_000) throw new BadRequestException("end must not be in the future");
    try {
      const row = await requestBackfill({ provider: body.provider, symbol: body.symbol, timeframe: body.timeframe, startTime: start, endTime: end });
      return row;
    } catch (error) {
      throw new ConflictException(error instanceof Error ? error.message : "Unable to request backfill");
    }
  }

  @Post("backfills/:id/reset")
  @UseGuards(AdminGuard)
  async resetBackfillJob(@Param("id") id: string) {
    if (!UUID.test(id)) throw new BadRequestException("Invalid backfill id");
    const row = await resetBackfill(id);
    if (!row) throw new ConflictException("Backfill job not found");
    return row;
  }

  @Post("retention")
  @UseGuards(AdminGuard)
  async retention(@Body() body: { deliveredNotificationDays?: unknown; resolvedAlertDays?: unknown }) {
    const delivered = body.deliveredNotificationDays === undefined ? undefined : Number(body.deliveredNotificationDays);
    const resolved = body.resolvedAlertDays === undefined ? undefined : Number(body.resolvedAlertDays);
    if (delivered !== undefined && (!Number.isInteger(delivered) || delivered < 1 || delivered > 3650)) throw new BadRequestException("deliveredNotificationDays must be 1..3650");
    if (resolved !== undefined && (!Number.isInteger(resolved) || resolved < 1 || resolved > 3650)) throw new BadRequestException("resolvedAlertDays must be 1..3650");
    return applyRetention({
      ...(delivered !== undefined ? { deliveredNotificationDays: delivered } : {}),
      ...(resolved !== undefined ? { resolvedAlertDays: resolved } : {})
    });
  }
}
