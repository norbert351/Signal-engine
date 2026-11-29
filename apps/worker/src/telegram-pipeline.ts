import {
  CRYPTO_KB_STRATEGY_SPECS,
  escapeTelegramHtml,
  evaluatePreSendGates,
  formatCryptoSignalHtml,
  formatLifecycleUpdateHtml,
  type PreSendGateInput,
  type SignalLifecycleEventType,
  type SignalOutputRecord
} from "@signal-engine/core";
import {
  botRuntimeState,
  db,
  notificationDeadLetters,
  notificationOutbox,
  signalGateRejections,
  signalLifecycleEvents,
  signalOutputRecords,
  strategyConfigs,
  systemAlerts,
  systemHealth
} from "@signal-engine/database";
import { upsertAlert } from "@signal-engine/database/system-repository";
import { and, desc, eq, gte, isNull, lte, sql as dsql } from "drizzle-orm";
import { classifyTelegramFailure } from "./telegram.js";

export type TelegramSendRequest = {
  chatId: string;
  text: string;
  parseMode: "HTML";
  replyToMessageId?: string;
};

export type TelegramSendResponse = {
  ok: boolean;
  statusCode: number;
  messageId?: string;
  retryAfterSeconds?: number;
  description?: string;
};

export type TelegramTransport = {
  sendMessage(req: TelegramSendRequest): Promise<TelegramSendResponse>;
};

export function createHttpTelegramTransport(token: string): TelegramTransport {
  return {
    async sendMessage(req: TelegramSendRequest): Promise<TelegramSendResponse> {
      const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          chat_id: req.chatId,
          text: req.text,
          parse_mode: req.parseMode,
          disable_web_page_preview: true,
          ...(req.replyToMessageId ? { reply_to_message_id: Number(req.replyToMessageId) } : {})
        }),
        signal: AbortSignal.timeout(10_000)
      });
      const payload = (await response.json().catch(() => ({ ok: false }))) as {
        ok?: boolean;
        result?: { message_id?: number };
        description?: string;
        parameters?: { retry_after?: number };
      };
      return {
        ok: response.ok && Boolean(payload.ok),
        statusCode: response.status,
        ...(payload.result?.message_id !== undefined ? { messageId: String(payload.result.message_id) } : {}),
        ...(payload.parameters?.retry_after !== undefined ? { retryAfterSeconds: payload.parameters.retry_after } : {}),
        ...(payload.description ? { description: payload.description } : {})
      };
    }
  };
}

export function createDryRunTelegramTransport(): TelegramTransport {
  let seq = 1000;
  return {
    async sendMessage(_req: TelegramSendRequest): Promise<TelegramSendResponse> {
      seq += 1;
      return { ok: true, statusCode: 200, messageId: `dryrun-${seq}` };
    }
  };
}

export async function processSignalCandidateWithGates(
  gateInput: PreSendGateInput,
  destination: string
): Promise<{
  accepted: boolean;
  signalId: string;
  reasonCodes: string[];
  outboxId?: string;
}> {
  const gate = evaluatePreSendGates(gateInput);
  const sig = gateInput.signal;

  if (!gate.allowed) {
    await db.insert(signalGateRejections).values({
      signalId: sig.signalId,
      strategyId: sig.strategyId,
      symbol: sig.symbol,
      timeframe: sig.timeframe,
      direction: sig.direction,
      primaryReason: gate.primaryReason ?? "GATE_REJECTED",
      reasonCodes: gate.reasonCodes,
      isSynthetic: sig.isSynthetic,
      details: {
        currentPrice: gateInput.currentPrice,
        openSignalCount: gateInput.openSignalCount,
        sameDirectionHighCorrCount: gateInput.sameDirectionHighCorrCount
      }
    });
    return { accepted: false, signalId: sig.signalId, reasonCodes: gate.reasonCodes };
  }

  const message = formatCryptoSignalHtml(sig);
  const eventKey = `signal:${sig.signalId}:${destination}`;

  const outboxId = await db.transaction(async (tx) => {
    await tx
      .insert(signalOutputRecords)
      .values({
        signalId: sig.signalId,
        symbol: sig.symbol,
        direction: sig.direction,
        timeframe: sig.timeframe,
        candleCloseTime: new Date(sig.candleCloseTime),
        strategyId: sig.strategyId,
        strategyVersion: sig.strategyVersion,
        strategyTier: sig.strategyTier,
        specHash: sig.specHash,
        isSynthetic: sig.isSynthetic,
        regime: sig.regime,
        entryPrice: String(sig.entry.price),
        stopLoss: String(sig.stopLoss),
        targets: sig.targets,
        rewardRisk: String(sig.rewardRisk),
        riskPctOfPrice: String(sig.riskPctOfPrice),
        status: "OPEN",
        expiresAt: new Date(sig.expiresAt),
        dataFreshnessSeconds: sig.dataFreshnessSeconds,
        payload: sig as unknown as Record<string, unknown>
      })
      .onConflictDoNothing({ target: signalOutputRecords.signalId });

    const [outbox] = await tx
      .insert(notificationOutbox)
      .values({
        channel: "telegram",
        destination,
        eventType: sig.isSynthetic ? "SYNTHETIC_TEST_SIGNAL" : "CRYPTO_SIGNAL",
        eventKey,
        message,
        status: "pending",
        nextAttemptAt: new Date(),
        metadata: { signalId: sig.signalId, isSynthetic: sig.isSynthetic }
      })
      .onConflictDoNothing({ target: notificationOutbox.eventKey })
      .returning({ id: notificationOutbox.id });

    return outbox?.id;
  });

  return {
    accepted: true,
    signalId: sig.signalId,
    reasonCodes: [],
    ...(outboxId ? { outboxId } : {})
  };
}

export async function recordAndEnqueueLifecycleUpdate(input: {
  signalId: string;
  eventType: SignalLifecycleEventType;
  realizedNetR: number | null;
  price?: number;
  note?: string;
  destination: string;
}): Promise<{ enqueued: boolean; eventKey: string }> {
  const [sig] = await db
    .select()
    .from(signalOutputRecords)
    .where(eq(signalOutputRecords.signalId, input.signalId))
    .limit(1);

  if (!sig) {
    throw new Error(`Signal not found for lifecycle update: ${input.signalId}`);
  }

  const text = formatLifecycleUpdateHtml({
    symbol: sig.symbol,
    direction: sig.direction as "LONG" | "SHORT",
    timeframe: sig.timeframe,
    eventType: input.eventType,
    realizedNetR: input.realizedNetR,
    ...(input.price !== undefined ? { price: input.price } : {}),
    ...(input.note ? { note: input.note } : {}),
    isSynthetic: sig.isSynthetic
  });

  const eventKey = `lifecycle:${input.signalId}:${input.eventType}:${input.destination}`;
  const terminalStatuses: Record<string, string> = {
    TP3_HIT: "CLOSED_WIN",
    STOPPED_OUT: "CLOSED_LOSS",
    EXPIRED_UNFILLED: "EXPIRED",
    INVALIDATED: "INVALIDATED",
    AMBIGUOUS_OUTCOME: "AMBIGUOUS"
  };

  await db.transaction(async (tx) => {
    await tx.insert(signalLifecycleEvents).values({
      signalId: input.signalId,
      eventType: input.eventType,
      ...(input.price !== undefined ? { price: String(input.price) } : {}),
      ...(input.realizedNetR !== null ? { realizedNetR: String(input.realizedNetR) } : {}),
      ...(input.note ? { note: input.note } : {})
    });

    const nextStatus = terminalStatuses[input.eventType];
    if (nextStatus || input.realizedNetR !== null) {
      await tx
        .update(signalOutputRecords)
        .set({
          ...(nextStatus ? { status: nextStatus } : {}),
          ...(input.realizedNetR !== null ? { realizedNetR: String(input.realizedNetR) } : {})
        })
        .where(eq(signalOutputRecords.signalId, input.signalId));
    }

    await tx
      .insert(notificationOutbox)
      .values({
        channel: "telegram",
        destination: input.destination,
        eventType: `LIFECYCLE_${input.eventType}`,
        eventKey,
        message: text,
        status: "pending",
        nextAttemptAt: new Date(),
        ...(sig.telegramMessageId ? { replyToMessageId: sig.telegramMessageId } : {}),
        metadata: { signalId: input.signalId, eventType: input.eventType }
      })
      .onConflictDoNothing({ target: notificationOutbox.eventKey });
  });

  return { enqueued: true, eventKey };
}

export async function deliverOutboxWithTransport(
  transport: TelegramTransport,
  options: { maxBatch?: number; jitterFn?: () => number; maxAttempts?: number } = {}
): Promise<{ delivered: number; retried: number; deadLettered: number; checked: number }> {
  const maxBatch = options.maxBatch ?? 25;
  const maxAttempts = options.maxAttempts ?? 8;
  const jitterFn = options.jitterFn ?? Math.random;

  const due = await db
    .select()
    .from(notificationOutbox)
    .where(and(eq(notificationOutbox.status, "pending"), lte(notificationOutbox.nextAttemptAt, new Date())))
    .orderBy(notificationOutbox.nextAttemptAt)
    .limit(maxBatch);

  let delivered = 0;
  let retried = 0;
  let deadLettered = 0;

  for (const item of due) {
    const text = item.message ?? "";
    if (!text) {
      await db
        .update(notificationOutbox)
        .set({ status: "dead_letter", deadLetteredAt: new Date(), lastError: "empty_message" })
        .where(eq(notificationOutbox.id, item.id));
      deadLettered += 1;
      continue;
    }

    let resp: TelegramSendResponse | undefined;
    try {
      resp = await transport.sendMessage({
        chatId: item.destination,
        text,
        parseMode: "HTML",
        ...(item.replyToMessageId ? { replyToMessageId: item.replyToMessageId } : {})
      });
      if (!resp.ok) {
        throw new Error(resp.description ? `Telegram HTTP ${resp.statusCode}: ${resp.description}` : `Telegram HTTP ${resp.statusCode}`);
      }

      const now = new Date();
      await db.transaction(async (tx) => {
        await tx
          .update(notificationOutbox)
          .set({
            status: "delivered",
            attempts: item.attempts + 1,
            lastAttemptAt: now,
            deliveredAt: now,
            providerMessageId: resp?.messageId ?? null,
            lastError: null
          })
          .where(eq(notificationOutbox.id, item.id));

        const metaSignalId = (item.metadata as { signalId?: string } | null)?.signalId;
        if (metaSignalId && resp?.messageId && (item.eventType === "CRYPTO_SIGNAL" || item.eventType === "SYNTHETIC_TEST_SIGNAL")) {
          await tx
            .update(signalOutputRecords)
            .set({ telegramMessageId: resp.messageId })
            .where(eq(signalOutputRecords.signalId, metaSignalId));
        }
      });
      delivered += 1;
    } catch (error) {
      const attempts = item.attempts + 1;
      const classified = classifyTelegramFailure(error, resp?.statusCode, resp?.retryAfterSeconds);
      const exhausted = classified.permanent || attempts >= maxAttempts;
      const baseDelay =
        classified.classification === "rate_limit"
          ? classified.retryDelayMs
          : Math.min(60 * 60_000, Math.max(classified.retryDelayMs, 2 ** attempts * 5000));
      const jitter = Math.round(baseDelay * 0.2 * jitterFn());
      const nextAttemptAt = new Date(Date.now() + baseDelay + jitter);
      const lastError = `[${classified.classification}] ${classified.message}`;

      if (exhausted) {
        await db.transaction(async (tx) => {
          await tx
            .update(notificationOutbox)
            .set({
              status: "dead_letter",
              attempts,
              lastAttemptAt: new Date(),
              deadLetteredAt: new Date(),
              lastError
            })
            .where(eq(notificationOutbox.id, item.id));

          await tx.insert(notificationDeadLetters).values({
            outboxId: item.id,
            ...(item.signalId ? { signalId: item.signalId } : {}),
            channel: item.channel,
            destination: item.destination,
            eventType: item.eventType,
            ...(item.eventKey ? { eventKey: item.eventKey } : {}),
            message: item.message,
            attempts,
            lastError,
            metadata: item.metadata ?? {}
          });
        });
        await upsertAlert({
          component: "telegram-outbox",
          severity: "critical",
          dedupeKey: `telegram:dead_letter:${item.id}`,
          message: `Telegram notification moved to dead-letter after ${attempts} attempts: ${lastError}`
        }).catch(() => undefined);
        deadLettered += 1;
      } else {
        await db
          .update(notificationOutbox)
          .set({
            status: "pending",
            attempts,
            lastAttemptAt: new Date(),
            nextAttemptAt,
            lastError
          })
          .where(eq(notificationOutbox.id, item.id));
        retried += 1;
      }
    }
  }

  return { delivered, retried, deadLettered, checked: due.length };
}

export async function handleOwnerTelegramCommand(input: {
  chatId: string | number;
  text: string;
  ownerChatId?: string;
  transport?: TelegramTransport;
}): Promise<{ handled: boolean; ignored: boolean; replyText?: string; command?: string }> {
  const owner = (input.ownerChatId ?? process.env.TELEGRAM_CHAT_ID ?? "").trim();
  if (!owner || String(input.chatId).trim() !== owner) {
    return { handled: false, ignored: true };
  }

  const cmd = input.text.trim().split(/\s+/)[0]?.toLowerCase() ?? "";
  let replyText = "";

  if (cmd === "/pause") {
    await db
      .insert(botRuntimeState)
      .values({ key: "telegram_signal_delivery", paused: true, updatedBy: `owner:${owner}`, updatedAt: new Date() })
      .onConflictDoUpdate({
        target: botRuntimeState.key,
        set: { paused: true, updatedBy: `owner:${owner}`, updatedAt: new Date() }
      });
    replyText = "<b>Signal Delivery Paused</b>\nForward recording remains active; Telegram alerts paused.";
  } else if (cmd === "/resume") {
    await db
      .insert(botRuntimeState)
      .values({ key: "telegram_signal_delivery", paused: false, updatedBy: `owner:${owner}`, updatedAt: new Date() })
      .onConflictDoUpdate({
        target: botRuntimeState.key,
        set: { paused: false, updatedBy: `owner:${owner}`, updatedAt: new Date() }
      });
    replyText = "<b>Signal Delivery Resumed</b>\nTelegram delivery for eligible signals is active.";
  } else if (cmd === "/status" || cmd === "/health") {
    const [healthRows, runtimeRows, pendingRows] = await Promise.all([
      db.select().from(systemHealth),
      db.select().from(botRuntimeState).where(eq(botRuntimeState.key, "telegram_signal_delivery")).limit(1),
      db.select({ cnt: dsql<number>`count(*)::int` }).from(notificationOutbox).where(eq(notificationOutbox.status, "pending"))
    ]);
    const errCount = healthRows.filter((r) => r.status === "error").length;
    const paused = runtimeRows[0]?.paused ?? false;
    replyText = [
      `<b>System Status</b>`,
      `• Components: ${healthRows.length} (errors: ${errCount})`,
      `• Delivery Paused: <code>${paused}</code>`,
      `• Pending Outbox: <code>${pendingRows[0]?.cnt ?? 0}</code>`,
      `• tradingExecution: <code>false</code>`
    ].join("\n");
  } else if (cmd === "/signals") {
    const open = await db
      .select()
      .from(signalOutputRecords)
      .where(eq(signalOutputRecords.status, "OPEN"))
      .orderBy(desc(signalOutputRecords.createdAt))
      .limit(10);
    replyText =
      open.length === 0
        ? "<b>Open Signals (0)</b>\nNo open signals."
        : `<b>Open Signals (${open.length})</b>\n` +
          open.map((s) => `• <code>${escapeTelegramHtml(s.symbol)}</code> ${s.direction} ${s.timeframe} [${s.strategyTier}]`).join("\n");
  } else if (cmd === "/strategies") {
    const core = await db.select().from(strategyConfigs);
    const kb = CRYPTO_KB_STRATEGY_SPECS.map((s) => `• <code>${s.strategyId}</code> [DISABLED] hash=${s.specHash}`);
    replyText = [
      `<b>Strategies (Read-Only)</b>`,
      `Core DB configs: ${core.length} (enabled: ${core.filter((c) => c.enabled).length})`,
      ...kb.slice(0, 12)
    ].join("\n");
  } else if (cmd === "/stats") {
    const rows = await db
      .select()
      .from(signalOutputRecords)
      .where(eq(signalOutputRecords.isSynthetic, false));
    const resolved = rows.filter((r) => r.realizedNetR !== null);
    const totalR = resolved.reduce((acc, r) => acc + Number(r.realizedNetR ?? 0), 0);
    const wins = resolved.filter((r) => Number(r.realizedNetR ?? 0) > 0).length;
    const warn = resolved.length < 30 ? " (LOW SAMPLE n&lt;30)" : "";
    replyText = [
      `<b>Hypothetical Track Record${warn}</b>`,
      `• Real Signals: ${rows.length} (resolved: ${resolved.length})`,
      `• Win Rate: ${resolved.length ? ((wins / resolved.length) * 100).toFixed(1) : "0.0"}%`,
      `• Net R: <code>${totalR >= 0 ? "+" : ""}${totalR.toFixed(2)}R</code>`
    ].join("\n");
  } else {
    replyText = "Unknown command. Available: /status, /signals, /stats, /strategies, /pause, /resume, /health";
  }

  if (input.transport) {
    await input.transport.sendMessage({
      chatId: owner,
      text: replyText,
      parseMode: "HTML"
    });
  }

  return { handled: true, ignored: false, replyText, command: cmd };
}

export async function buildDigestHtml(period: "daily" | "weekly", now = new Date()): Promise<string> {
  const hours = period === "daily" ? 24 : 168;
  const since = new Date(now.getTime() - hours * 3600_000);

  const [sentSignals, rejections, alerts] = await Promise.all([
    db
      .select()
      .from(signalOutputRecords)
      .where(and(eq(signalOutputRecords.isSynthetic, false), gte(signalOutputRecords.createdAt, since))),
    db.select().from(signalGateRejections).where(gte(signalGateRejections.createdAt, since)),
    db.select().from(systemAlerts).where(gte(systemAlerts.lastSeenAt, since))
  ]);

  const resolved = sentSignals.filter((s) => s.realizedNetR !== null);
  const netR = resolved.reduce((acc, s) => acc + Number(s.realizedNetR ?? 0), 0);

  return [
    `<b>Signal Engine ${period === "daily" ? "Daily" : "Weekly"} Digest</b>`,
    `Window: last ${hours}h (until ${now.toISOString()})`,
    `• Signals Sent (real): <code>${sentSignals.length}</code> (resolved: ${resolved.length})`,
    `• Running Hypothetical R: <code>${netR >= 0 ? "+" : ""}${netR.toFixed(2)}R</code>`,
    `• Pre-Send Gate Rejections: <code>${rejections.length}</code>`,
    `• Data/Health Incidents: <code>${alerts.length}</code>`,
    `<i>Hypothetical research signal. Not financial advice. No execution.</i>`
  ].join("\n");
}
