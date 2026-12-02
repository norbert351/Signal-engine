import { describe, expect, it } from "vitest";
import {
  computeDeterministicSignalId,
  formatCryptoSignalHtml,
  resolveAuthoritativeQualificationStatus,
  selectActionableSignal,
  type SignalOutputRecord
} from "@signal-engine/core";
import { db, notificationDeadLetters, notificationOutbox, signalGateRejections, signalOutputRecords } from "@signal-engine/database";
import { eq } from "drizzle-orm";
import {
  deliverOutboxWithTransport,
  processSignalCandidateWithGates,
  recordAndEnqueueLifecycleUpdate,
  type TelegramTransport
} from "./telegram-pipeline.js";

function makeFixtureSignal(overrides: Partial<SignalOutputRecord> & { suffix: string }): SignalOutputRecord {
  const closeTime = "2026-12-01T20:00:00.000Z";
  const strategyId = overrides.strategyId ?? "SYNTHETIC-LAUNCH-SIM-V1";
  const specHash = overrides.specHash ?? `sim_${overrides.suffix}`;
  return {
    signalId: computeDeterministicSignalId({
      specHash,
      symbol: overrides.symbol ?? "BTCUSDT",
      timeframe: overrides.timeframe ?? "4h",
      candleCloseTime: closeTime,
      direction: overrides.direction ?? "LONG"
    }),
    symbol: overrides.symbol ?? "BTCUSDT",
    direction: overrides.direction ?? "LONG",
    timeframe: overrides.timeframe ?? "4h",
    candleCloseTime: closeTime,
    strategyId,
    strategyVersion: "1.0.0",
    strategyTier: overrides.strategyTier ?? "SYNTHETIC_TEST",
    specHash,
    isSynthetic: overrides.isSynthetic ?? true,
    regime: "TREND_UP",
    entry: overrides.entry ?? { price: 95000, min: 94950, max: 95050 },
    stopLoss: overrides.stopLoss ?? 93100,
    targets: overrides.targets ?? [
      { label: "TP1", price: 97850, rewardRisk: 1.5, allocationPct: 50 },
      { label: "TP2", price: 98800, rewardRisk: 2.0, allocationPct: 30 },
      { label: "TP3", price: 100700, rewardRisk: 3.0, allocationPct: 20 }
    ],
    rewardRisk: overrides.rewardRisk ?? 2.0,
    riskPctOfPrice: overrides.riskPctOfPrice ?? 2.0,
    htfAlignmentSummary: "1d EMA20 > EMA50 aligned",
    htfConflicts: [],
    reasons: ["Private public-launch simulation fixture"],
    riskWarnings: ["Simulation fixture only"],
    validityWindowSeconds: 14400,
    expiresAt: "2026-12-02T00:00:00.000Z",
    createdAt: "2026-12-01T20:00:05.000Z",
    dataFreshnessSeconds: 5,
    ...overrides
  };
}

describe("Phase 5.5 Private Public-Launch Simulation", () => {
  it("verifies all 9 launch-readiness scenarios without public delivery", async () => {
    const tag = `${Date.now()}`;
    const privateDest = "-100999000111";

    // 1. Message formatting includes required Phase 5.4 fields
    const approvedSig = makeFixtureSignal({ suffix: `ok_${tag}` });
    const html = formatCryptoSignalHtml(approvedSig);
    expect(html).toContain(approvedSig.signalId);
    expect(html).toContain(approvedSig.createdAt);
    expect(html).toContain(approvedSig.candleCloseTime);
    expect(html).toContain("Invalidation:");
    expect(html).toContain("Entry:");
    expect(html).toContain("Stop-Loss:");
    expect(html).toContain("TP1");

    const cleanupIds = [approvedSig.signalId];

    try {
      // 2. Rejected fixture (invalid R:R < 1.5)
      const rejectedSig = makeFixtureSignal({ suffix: `rej_${tag}`, rewardRisk: 0.9 });
      cleanupIds.push(rejectedSig.signalId);
      const rejRes = await processSignalCandidateWithGates(
        {
          signal: rejectedSig,
          symbolFresh: true,
          htfFresh: true,
          duplicateExists: false,
          cooldownActive: false,
          openSignalCount: 0,
          sameDirectionHighCorrCount: 0,
          currentPrice: 95000,
          systemHealthStatus: "ok",
          deliveryPaused: false
        },
        privateDest
      );
      expect(rejRes.accepted).toBe(false);
      expect(rejRes.reasonCodes).toContain("MIN_REWARD_RISK");

      // 3. Stale-data fixture
      const staleSig = makeFixtureSignal({ suffix: `stale_${tag}` });
      cleanupIds.push(staleSig.signalId);
      const staleRes = await processSignalCandidateWithGates(
        {
          signal: staleSig,
          symbolFresh: false,
          htfFresh: true,
          duplicateExists: false,
          cooldownActive: false,
          openSignalCount: 0,
          sameDirectionHighCorrCount: 0,
          currentPrice: 95000,
          systemHealthStatus: "ok",
          deliveryPaused: false
        },
        privateDest
      );
      expect(staleRes.accepted).toBe(false);
      expect(staleRes.reasonCodes).toContain("STALE_SYMBOL_DATA");

      // 4. Insufficient-evidence & RETIRED strategies remain blocked even with caller QUALIFIED label
      expect(resolveAuthoritativeQualificationStatus("SQ-SWING-1D-VOL-EXP-TREND-V1", "QUALIFIED")).toBe("INSUFFICIENT_EVIDENCE");
      expect(resolveAuthoritativeQualificationStatus("ema-trend-pullback", "QUALIFIED")).toBe("RETIRED");
      const sel = selectActionableSignal({
        symbol: "BTCUSDT",
        timeframe: "4h",
        currentRegime: "TREND_UP",
        dataFreshnessOk: true,
        candidates: [
          {
            signal: {
              strategyId: "SQ-SWING-1D-VOL-EXP-TREND-V1",
              strategyVersion: "1.0.0",
              symbol: "BTCUSDT",
              timeframe: "1d",
              direction: "LONG",
              signalTime: 1700000000000,
              entryPrice: 95000,
              stopLoss: 93100,
              takeProfit: 98800,
              riskRewardRatio: 2.0,
              rationale: ["Spoofed caller status test"]
            },
            qualificationStatus: "QUALIFIED",
            suitableRegimes: ["TREND_UP"],
            historicalExpectancyR: 0.4,
            historicalOosPf: 1.7,
            clusterCiLowerR: 0.1,
            correlationGroup: "vol"
          },
          {
            signal: {
              strategyId: "ema-trend-pullback",
              strategyVersion: "1.0.0",
              symbol: "BTCUSDT",
              timeframe: "4h",
              direction: "LONG",
              signalTime: 1700000000000,
              entryPrice: 95000,
              stopLoss: 93100,
              takeProfit: 98800,
              riskRewardRatio: 2.0,
              rationale: ["Spoofed retired test"]
            },
            qualificationStatus: "QUALIFIED",
            suitableRegimes: ["TREND_UP"],
            historicalExpectancyR: 0.3,
            historicalOosPf: 1.5,
            clusterCiLowerR: 0.1,
            correlationGroup: "ema"
          }
        ]
      });
      expect(sel.decision).toBe("NO_TRADE");
      expect(sel.rejectionReasons).toContain("SQ-SWING-1D-VOL-EXP-TREND-V1:STATUS_INSUFFICIENT_EVIDENCE");
      expect(sel.rejectionReasons).toContain("ema-trend-pullback:STATUS_RETIRED");

      // 5. Approved test fixture enqueue + duplicate enqueue prevention
      const acc = await processSignalCandidateWithGates(
        {
          signal: approvedSig,
          symbolFresh: true,
          htfFresh: true,
          duplicateExists: false,
          cooldownActive: false,
          openSignalCount: 0,
          sameDirectionHighCorrCount: 0,
          currentPrice: 95000,
          systemHealthStatus: "ok",
          deliveryPaused: false
        },
        privateDest
      );
      expect(acc.accepted).toBe(true);
      expect(acc.outboxId).toBeTruthy();

      const dup = await processSignalCandidateWithGates(
        {
          signal: approvedSig,
          symbolFresh: true,
          htfFresh: true,
          duplicateExists: false,
          cooldownActive: false,
          openSignalCount: 0,
          sameDirectionHighCorrCount: 0,
          currentPrice: 95000,
          systemHealthStatus: "ok",
          deliveryPaused: false
        },
        privateDest
      );
      expect(dup.outboxId).toBeUndefined();

      let sendCalls = 0;
      const transport: TelegramTransport = {
        async sendMessage() {
          sendCalls += 1;
          return { ok: true, statusCode: 200, messageId: `sim-${sendCalls}` };
        }
      };

      // 6. Paused-delivery scenario blocks without calling transport
      const pausedRun = await deliverOutboxWithTransport(transport, {
        maxBatch: 5,
        readGlobalPauseFromDb: async () => ({ found: true, paused: true }),
        readRedisAuthorization: async () => true,
        env: { TELEGRAM_DELIVERY_ENABLED: "true", NODE_ENV: "test" },
        botToken: "123456:sim",
        runtimeAuthorized: true
      });
      expect(pausedRun.delivered).toBe(0);
      expect(pausedRun.blocked).toBeGreaterThanOrEqual(1);
      expect(sendCalls).toBe(0);

      // Reset nextAttemptAt to deliver with scoped authorization
      await db
        .update(notificationOutbox)
        .set({ nextAttemptAt: new Date(Date.now() - 1000) })
        .where(eq(notificationOutbox.id, acc.outboxId!));

      const simOpts = {
        maxBatch: 5,
        jitterFn: () => 0,
        readGlobalPauseFromDb: async () => ({ found: true, paused: false }),
        readRedisAuthorization: async () => true,
        env: { TELEGRAM_DELIVERY_ENABLED: "true", NODE_ENV: "test" },
        botToken: "123456:sim",
        runtimeAuthorized: true
      };
      const okRun = await deliverOutboxWithTransport(transport, simOpts);
      expect(okRun.delivered).toBe(1);
      expect(sendCalls).toBe(1);

      // 7. Worker restart simulation does not re-deliver
      const afterRestartRun = await deliverOutboxWithTransport(transport, simOpts);
      expect(afterRestartRun.delivered).toBe(0);
      expect(sendCalls).toBe(1);

      // 8. Failed Telegram request (403 -> dead-lettered) on lifecycle update
      await recordAndEnqueueLifecycleUpdate({
        signalId: approvedSig.signalId,
        eventType: "TP1_HIT",
        realizedNetR: 1.5,
        price: 97850,
        destination: privateDest
      });
      const failTransport: TelegramTransport = {
        async sendMessage() {
          return { ok: false, statusCode: 403, description: "Forbidden: bot blocked by user" };
        }
      };
      const failRun = await deliverOutboxWithTransport(failTransport, simOpts);
      expect(failRun.deadLettered).toBeGreaterThanOrEqual(1);
    } finally {
      for (const sid of cleanupIds) {
        await db.delete(notificationDeadLetters).where(eq(notificationDeadLetters.eventKey, `lifecycle:${sid}:TP1_HIT:${privateDest}`));
        await db.delete(notificationOutbox).where(eq(notificationOutbox.eventKey, `signal:${sid}:${privateDest}`));
        await db.delete(notificationOutbox).where(eq(notificationOutbox.eventKey, `lifecycle:${sid}:TP1_HIT:${privateDest}`));
        await db.delete(signalGateRejections).where(eq(signalGateRejections.signalId, sid));
        await db.delete(signalOutputRecords).where(eq(signalOutputRecords.signalId, sid));
      }
    }
  });
});
