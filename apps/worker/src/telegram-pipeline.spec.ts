import { describe, expect, it } from "vitest";
import { computeDeterministicSignalId, type SignalOutputRecord } from "@signal-engine/core";
import {
  db,
  notificationDeadLetters,
  notificationOutbox,
  signalGateRejections,
  signalLifecycleEvents,
  signalOutputRecords
} from "@signal-engine/database";
import { eq } from "drizzle-orm";
import {
  buildDigestHtml,
  deliverOutboxWithTransport,
  handleOwnerTelegramCommand,
  processSignalCandidateWithGates,
  recordAndEnqueueLifecycleUpdate,
  type TelegramTransport
} from "./telegram-pipeline.js";

function makeSyntheticSignal(suffix: string): SignalOutputRecord {
  const closeTime = "2026-11-29T18:59:59.999Z";
  return {
    signalId: computeDeterministicSignalId({
      specHash: `synth_${suffix}`,
      symbol: "BTCUSDT",
      timeframe: "1h",
      candleCloseTime: closeTime,
      direction: "LONG"
    }),
    symbol: "BTCUSDT",
    direction: "LONG",
    timeframe: "1h",
    candleCloseTime: closeTime,
    strategyId: "SYNTHETIC-TEST-V1",
    strategyVersion: "1.0.0",
    strategyTier: "SYNTHETIC_TEST",
    specHash: `synth_${suffix}`,
    isSynthetic: true,
    regime: "TREND_UP",
    entry: { price: 90000, min: 89950, max: 90050 },
    stopLoss: 88200,
    targets: [
      { label: "TP1", price: 92700, rewardRisk: 1.5, allocationPct: 50 },
      { label: "TP2", price: 93600, rewardRisk: 2.0, allocationPct: 30 },
      { label: "TP3", price: 95400, rewardRisk: 3.0, allocationPct: 20 }
    ],
    rewardRisk: 2.0,
    riskPctOfPrice: 2.0,
    htfAlignmentSummary: "4h EMA20 > EMA50 aligned",
    htfConflicts: [],
    reasons: ["Synthetic end-to-end verification signal"],
    riskWarnings: ["Test only"],
    validityWindowSeconds: 3600,
    expiresAt: "2026-11-29T20:00:00.000Z",
    createdAt: "2026-11-29T19:00:00.000Z",
    dataFreshnessSeconds: 5
  };
}

describe("Phase 3 Telegram Outbox, Lifecycle & Commands Integration", () => {
  it("runs full path: gates -> atomic outbox -> idempotent delivery -> lifecycle reply -> owner commands", async () => {
    const tag = `${Date.now()}`;
    const sig = makeSyntheticSignal(tag);
    const ownerChat = "999111222";

    try {
      // 1. Rejected gate logs to signal_gate_rejections
      const rej = await processSignalCandidateWithGates(
        {
          signal: sig,
          symbolFresh: false,
          htfFresh: true,
          duplicateExists: false,
          cooldownActive: false,
          openSignalCount: 0,
          sameDirectionHighCorrCount: 0,
          currentPrice: 90000,
          systemHealthStatus: "ok",
          deliveryPaused: false
        },
        ownerChat
      );
      expect(rej.accepted).toBe(false);
      expect(rej.reasonCodes).toContain("STALE_SYMBOL_DATA");

      // 2. Accepted signal commits signal_output_records + notification_deliveries atomically
      const acc = await processSignalCandidateWithGates(
        {
          signal: sig,
          symbolFresh: true,
          htfFresh: true,
          duplicateExists: false,
          cooldownActive: false,
          openSignalCount: 0,
          sameDirectionHighCorrCount: 0,
          currentPrice: 90020,
          systemHealthStatus: "ok",
          deliveryPaused: false
        },
        ownerChat
      );
      expect(acc.accepted).toBe(true);
      expect(acc.outboxId).toBeTruthy();

      // Duplicate enqueue with same signalId is idempotent (no second outbox row)
      const dup = await processSignalCandidateWithGates(
        {
          signal: sig,
          symbolFresh: true,
          htfFresh: true,
          duplicateExists: false,
          cooldownActive: false,
          openSignalCount: 0,
          sameDirectionHighCorrCount: 0,
          currentPrice: 90020,
          systemHealthStatus: "ok",
          deliveryPaused: false
        },
        ownerChat
      );
      expect(dup.outboxId).toBeUndefined();

      // 3. Mock transport: first 429 retry_after, then success
      const sentCalls: Array<{ chatId: string; replyToMessageId?: string }> = [];
      let callNum = 0;
      const mockTransport: TelegramTransport = {
        async sendMessage(req) {
          callNum += 1;
          sentCalls.push({ chatId: req.chatId, replyToMessageId: req.replyToMessageId });
          if (callNum === 1) {
            return { ok: false, statusCode: 429, retryAfterSeconds: 0, description: "Too Many Requests: retry after 0" };
          }
          return { ok: true, statusCode: 200, messageId: `77${callNum}` };
        }
      };

      const gateTestOpts = {
        jitterFn: () => 0,
        readGlobalPauseFromDb: async () => ({ found: true, paused: false }),
        readRedisAuthorization: async () => true,
        env: { TELEGRAM_DELIVERY_ENABLED: "true", NODE_ENV: "test" },
        botToken: "mock-test-token",
        runtimeAuthorized: true
      };

      const d1 = await deliverOutboxWithTransport(mockTransport, gateTestOpts);
      expect(d1.retried).toBe(1);

      // Force nextAttemptAt to past to test immediate retry delivery
      await db
        .update(notificationOutbox)
        .set({ nextAttemptAt: new Date(Date.now() - 1000) })
        .where(eq(notificationOutbox.eventKey, `signal:${sig.signalId}:${ownerChat}`));

      const d2 = await deliverOutboxWithTransport(mockTransport, gateTestOpts);
      expect(d2.delivered).toBe(1);

      // 4. Lifecycle update replies in-thread to stored telegramMessageId
      const lc = await recordAndEnqueueLifecycleUpdate({
        signalId: sig.signalId,
        eventType: "TP1_HIT",
        realizedNetR: 1.48,
        price: 92700,
        destination: ownerChat
      });
      expect(lc.enqueued).toBe(true);

      const d3 = await deliverOutboxWithTransport(mockTransport, gateTestOpts);
      expect(d3.delivered).toBe(1);
      expect(sentCalls[2]?.replyToMessageId).toBe("772");

      // 5. Command authorization: non-owner ignored silently, owner accepted
      const nonOwner = await handleOwnerTelegramCommand({ chatId: "111000999", text: "/status", ownerChatId: ownerChat });
      expect(nonOwner.ignored).toBe(true);
      expect(nonOwner.handled).toBe(false);

      const ownerStatus = await handleOwnerTelegramCommand({ chatId: ownerChat, text: "/status", ownerChatId: ownerChat });
      expect(ownerStatus.handled).toBe(true);
      expect(ownerStatus.replyText).toContain("tradingExecution");

      const ownerPerf = await handleOwnerTelegramCommand({ chatId: ownerChat, text: "/performance", ownerChatId: ownerChat });
      expect(ownerPerf.handled).toBe(true);
      expect(ownerPerf.replyText).toContain("Hypothetical Performance");

      const ownerExps = await handleOwnerTelegramCommand({ chatId: ownerChat, text: "/experiments", ownerChatId: ownerChat });
      expect(ownerExps.handled).toBe(true);
      expect(ownerExps.replyText).toContain("EXP-08-FORWARD-SHADOW-V1");
      expect(ownerExps.replyText).toContain("Live: NOT_QUALIFIED");

      const digest = await buildDigestHtml("daily");
      expect(digest).toContain("Daily Digest");
    } finally {
      await db.delete(signalLifecycleEvents).where(eq(signalLifecycleEvents.signalId, sig.signalId));
      await db.delete(signalOutputRecords).where(eq(signalOutputRecords.signalId, sig.signalId));
      await db.delete(signalGateRejections).where(eq(signalGateRejections.signalId, sig.signalId));
      await db.delete(notificationOutbox).where(eq(notificationOutbox.eventKey, `signal:${sig.signalId}:${ownerChat}`));
      await db.delete(notificationOutbox).where(eq(notificationOutbox.eventKey, `lifecycle:${sig.signalId}:TP1_HIT:${ownerChat}`));
    }
  });

  it("dead-letters permanent Telegram errors (400/403) without infinite retries", async () => {
    const badKey = `deadletter:test:${Date.now()}`;
    const [row] = await db
      .insert(notificationOutbox)
      .values({
        channel: "telegram",
        destination: "bad-chat",
        eventType: "TEST_NOTIFICATION",
        eventKey: badKey,
        message: "<b>Bad</b>",
        status: "pending",
        nextAttemptAt: new Date()
      })
      .returning({ id: notificationOutbox.id });

    try {
      const failTransport: TelegramTransport = {
        async sendMessage() {
          return { ok: false, statusCode: 403, description: "Forbidden: bot was blocked by the user" };
        }
      };
      const res = await deliverOutboxWithTransport(failTransport, {
        readGlobalPauseFromDb: async () => ({ found: true, paused: false }),
        readRedisAuthorization: async () => true,
        env: { TELEGRAM_DELIVERY_ENABLED: "true", NODE_ENV: "test" },
        botToken: "mock-test-token",
        runtimeAuthorized: true
      });
      expect(res.deadLettered).toBe(1);

      const dl = await db
        .select()
        .from(notificationDeadLetters)
        .where(eq(notificationDeadLetters.outboxId, row!.id));
      expect(dl.length).toBe(1);
    } finally {
      await db.delete(notificationDeadLetters).where(eq(notificationDeadLetters.outboxId, row!.id));
      await db.delete(notificationOutbox).where(eq(notificationOutbox.id, row!.id));
    }
  });
});
