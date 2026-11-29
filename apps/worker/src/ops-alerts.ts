import { statfsSync } from "node:fs";
import { escapeTelegramHtml } from "@signal-engine/core";
import { aiUsageRecords, botRuntimeState, db, notificationDeadLetters, notificationOutbox } from "@signal-engine/database";
import { resolveAlert, upsertAlert } from "@signal-engine/database/system-repository";
import { and, eq, gte, isNull, sql as dsql } from "drizzle-orm";

export type OpsCheckInput = {
  staleSymbolCount: number;
  missingHeartbeats: string[];
  queueWaitCount: number;
  stalledJobCount: number;
  failedJobCount: number;
  binanceErrorCount: number;
  dbHealthy: boolean;
  redisHealthy: boolean;
  diskUsedPct: number;
  cpuPsiAvg60: number;
  memPsiAvg10: number;
  deadLetterCount: number;
  aiDailySpendUsd: number;
  aiDailyCapUsd: number;
};

export type OpsAlertItem = {
  dedupeKey: string;
  component: string;
  severity: "warning" | "critical";
  message: string;
};

export function evaluateOpsConditions(input: OpsCheckInput): OpsAlertItem[] {
  const alerts: OpsAlertItem[] = [];
  if (input.staleSymbolCount > 0) {
    alerts.push({
      dedupeKey: "ops:stale_market_data",
      component: "market-data",
      severity: "critical",
      message: `${input.staleSymbolCount} crypto symbol(s) have stale market data; signal generation auto-paused.`
    });
  }
  if (input.missingHeartbeats.length > 0) {
    alerts.push({
      dedupeKey: "ops:worker_heartbeat_missing",
      component: "worker-heartbeats",
      severity: "critical",
      message: `Missing worker heartbeat(s): ${input.missingHeartbeats.join(", ")}`
    });
  }
  if (input.queueWaitCount > 25 || input.stalledJobCount > 0) {
    alerts.push({
      dedupeKey: "ops:queue_backlog_or_stalled",
      component: "bullmq",
      severity: "warning",
      message: `BullMQ backlog/stalled jobs: wait=${input.queueWaitCount}, stalled=${input.stalledJobCount}`
    });
  }
  if (input.failedJobCount >= 3) {
    alerts.push({
      dedupeKey: "ops:repeated_job_failures",
      component: "bullmq",
      severity: "warning",
      message: `Repeated BullMQ job failures detected: failed=${input.failedJobCount}`
    });
  }
  if (input.binanceErrorCount >= 3) {
    alerts.push({
      dedupeKey: "ops:binance_errors_429",
      component: "provider:binance_usdm",
      severity: "warning",
      message: `Binance REST errors / 429 spikes detected: count=${input.binanceErrorCount}`
    });
  }
  if (!input.dbHealthy || !input.redisHealthy) {
    alerts.push({
      dedupeKey: "ops:infra_down",
      component: "infrastructure",
      severity: "critical",
      message: `Infrastructure unhealthy: db=${input.dbHealthy}, redis=${input.redisHealthy}`
    });
  }
  if (input.diskUsedPct > 80) {
    alerts.push({
      dedupeKey: "ops:disk_high",
      component: "host-disk",
      severity: "warning",
      message: `Host disk usage above 80%: ${input.diskUsedPct.toFixed(1)}%`
    });
  }
  if (input.cpuPsiAvg60 > 80) {
    alerts.push({
      dedupeKey: "ops:cpu_psi_high",
      component: "host-cpu",
      severity: "warning",
      message: `CPU PSI avg60 sustained high: ${input.cpuPsiAvg60.toFixed(1)}%`
    });
  }
  if (input.memPsiAvg10 > 10) {
    alerts.push({
      dedupeKey: "ops:memory_pressure",
      component: "host-memory",
      severity: "critical",
      message: `Active memory pressure / swap thrash detected: mem_psi_avg10=${input.memPsiAvg10.toFixed(2)}%`
    });
  }
  if (input.deadLetterCount > 0) {
    alerts.push({
      dedupeKey: "ops:outbox_dead_letters",
      component: "telegram-outbox",
      severity: "critical",
      message: `Telegram outbox has ${input.deadLetterCount} dead-lettered notification(s).`
    });
  }
  if (input.aiDailySpendUsd >= input.aiDailyCapUsd) {
    alerts.push({
      dedupeKey: "ops:ai_cost_cap_reached",
      component: "ai-budget",
      severity: "warning",
      message: `Daily AI cost cap reached ($${input.aiDailySpendUsd.toFixed(4)} >= $${input.aiDailyCapUsd.toFixed(2)}); using deterministic text.`
    });
  }
  return alerts;
}

export async function syncOpsAlertsAndNotify(
  input: OpsCheckInput,
  destination: string,
  allKnownKeys: string[] = [
    "ops:stale_market_data",
    "ops:worker_heartbeat_missing",
    "ops:queue_backlog_or_stalled",
    "ops:repeated_job_failures",
    "ops:binance_errors_429",
    "ops:infra_down",
    "ops:disk_high",
    "ops:cpu_psi_high",
    "ops:memory_pressure",
    "ops:outbox_dead_letters",
    "ops:ai_cost_cap_reached"
  ]
): Promise<{ triggered: number; recovered: number }> {
  const active = evaluateOpsConditions(input);
  const activeKeys = new Set(active.map((a) => a.dedupeKey));
  let triggered = 0;
  let recovered = 0;

  for (const item of active) {
    const res = await upsertAlert({
      component: item.component,
      severity: item.severity,
      dedupeKey: item.dedupeKey,
      message: item.message
    });
    if (res.isNew && destination) {
      await db
        .insert(notificationOutbox)
        .values({
          channel: "telegram",
          destination,
          eventType: "OPS_ALERT",
          eventKey: `${item.dedupeKey}:open:${res.alert.firstSeenAt.toISOString()}`,
          message: `<b>[OPS ALERT — ${escapeTelegramHtml(item.severity.toUpperCase())}]</b>\n${escapeTelegramHtml(item.message)}`,
          status: "pending",
          nextAttemptAt: new Date()
        })
        .onConflictDoNothing({ target: notificationOutbox.eventKey });
      triggered += 1;
    }
  }

  for (const key of allKnownKeys) {
    if (activeKeys.has(key)) continue;
    const resolved = await resolveAlert(key);
    if (resolved && destination) {
      await db
        .insert(notificationOutbox)
        .values({
          channel: "telegram",
          destination,
          eventType: "OPS_RECOVERY",
          eventKey: `${key}:resolved:${new Date().toISOString().slice(0, 16)}`,
          message: `<b>[OPS RECOVERED]</b>\n<code>${escapeTelegramHtml(key)}</code> has returned to healthy state.`,
          status: "pending",
          nextAttemptAt: new Date()
        })
        .onConflictDoNothing({ target: notificationOutbox.eventKey });
      recovered += 1;
    }
  }

  // Self-healing: auto-pause signal generation when market data is stale
  if (input.staleSymbolCount > 0) {
    await db
      .insert(botRuntimeState)
      .values({ key: "telegram_signal_delivery", paused: true, updatedBy: "ops:stale_data_guard", updatedAt: new Date() })
      .onConflictDoUpdate({
        target: botRuntimeState.key,
        set: { paused: true, updatedBy: "ops:stale_data_guard", updatedAt: new Date() }
      })
      .catch(() => undefined);
  }

  return { triggered, recovered };
}

export async function checkAiDailyCostCap(capUsd = Number(process.env.AI_DAILY_COST_CAP_USD ?? "1.0")): Promise<{
  allowed: boolean;
  todaySpendUsd: number;
  capUsd: number;
}> {
  const windowDate = new Date().toISOString().slice(0, 10);
  const rows = await db
    .select({ total: dsql<string>`COALESCE(SUM(${aiUsageRecords.estimatedCostUsd}), 0)::text` })
    .from(aiUsageRecords)
    .where(eq(aiUsageRecords.windowDate, windowDate));
  const todaySpendUsd = Number(rows[0]?.total ?? 0);
  return {
    allowed: todaySpendUsd < capUsd,
    todaySpendUsd,
    capUsd
  };
}

export function getHostDiskUsedPct(path = "."): number {
  const st = statfsSync(path);
  const total = st.blocks * st.bsize;
  const free = st.bavail * st.bsize;
  if (total <= 0) return 0;
  return ((total - free) / total) * 100;
}
