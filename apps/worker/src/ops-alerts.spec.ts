import { describe, expect, it } from "vitest";
import { db, notificationOutbox, systemAlerts } from "@signal-engine/database";
import { eq } from "drizzle-orm";
import { checkAiDailyCostCap, evaluateOpsConditions, syncOpsAlertsAndNotify } from "./ops-alerts.js";

describe("Phase 4 OPS Alerting, Self-Healing & AI Cost Cap", () => {
  it("evaluates all required OPS conditions deterministically", () => {
    const alerts = evaluateOpsConditions({
      staleSymbolCount: 2,
      missingHeartbeats: ["worker:scanner"],
      queueWaitCount: 30,
      stalledJobCount: 1,
      failedJobCount: 4,
      binanceErrorCount: 5,
      dbHealthy: false,
      redisHealthy: true,
      diskUsedPct: 85,
      cpuPsiAvg60: 85,
      memPsiAvg10: 12,
      deadLetterCount: 1,
      aiDailySpendUsd: 1.05,
      aiDailyCapUsd: 1.0
    });
    expect(alerts.map((a) => a.dedupeKey)).toEqual([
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
    ]);
  });

  it("deduplicates OPS alerts and emits OPS RECOVERED on resolution", async () => {
    const chat = "ops-test-chat";
    const key = "ops:disk_high";
    try {
      const r1 = await syncOpsAlertsAndNotify(
        {
          staleSymbolCount: 0,
          missingHeartbeats: [],
          queueWaitCount: 0,
          stalledJobCount: 0,
          failedJobCount: 0,
          binanceErrorCount: 0,
          dbHealthy: true,
          redisHealthy: true,
          diskUsedPct: 85,
          cpuPsiAvg60: 20,
          memPsiAvg10: 0,
          deadLetterCount: 0,
          aiDailySpendUsd: 0.1,
          aiDailyCapUsd: 1.0
        },
        chat,
        [key]
      );
      expect(r1.triggered).toBe(1);

      // Second call while still high must deduplicate (0 new notifications)
      const r2 = await syncOpsAlertsAndNotify(
        {
          staleSymbolCount: 0,
          missingHeartbeats: [],
          queueWaitCount: 0,
          stalledJobCount: 0,
          failedJobCount: 0,
          binanceErrorCount: 0,
          dbHealthy: true,
          redisHealthy: true,
          diskUsedPct: 86,
          cpuPsiAvg60: 20,
          memPsiAvg10: 0,
          deadLetterCount: 0,
          aiDailySpendUsd: 0.1,
          aiDailyCapUsd: 1.0
        },
        chat,
        [key]
      );
      expect(r2.triggered).toBe(0);

      // Recovery emits OPS RECOVERED
      const r3 = await syncOpsAlertsAndNotify(
        {
          staleSymbolCount: 0,
          missingHeartbeats: [],
          queueWaitCount: 0,
          stalledJobCount: 0,
          failedJobCount: 0,
          binanceErrorCount: 0,
          dbHealthy: true,
          redisHealthy: true,
          diskUsedPct: 70,
          cpuPsiAvg60: 20,
          memPsiAvg10: 0,
          deadLetterCount: 0,
          aiDailySpendUsd: 0.1,
          aiDailyCapUsd: 1.0
        },
        chat,
        [key]
      );
      expect(r3.recovered).toBe(1);

      const cap = await checkAiDailyCostCap(1.0);
      expect(cap.allowed).toBe(true);
    } finally {
      await db.delete(notificationOutbox).where(eq(notificationOutbox.destination, chat));
      await db.delete(systemAlerts).where(eq(systemAlerts.dedupeKey, key));
    }
  });
});
