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
  listExperimentAssessmentsDb,
  listForwardExperimentsDb,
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
import { connection, readRedisTelegramAuthorization } from "./queues.js";
import { classifyTelegramFailure } from "./telegram.js";
import {
  createAuthoritativeHttpTelegramTransport,
  dispatchTelegramMessageWithGate,
  type TelegramGateSendRequest,
  type TelegramGateSendResponse,
  type TelegramGateTransport
} from "./telegram-gate.js";

export type TelegramSendRequest = TelegramGateSendRequest;
export type TelegramSendResponse = TelegramGateSendResponse;
export type TelegramTransport = TelegramGateTransport;

export function createHttpTelegramTransport(token: string): TelegramTransport {
  return createAuthoritativeHttpTelegramTransport(token);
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
  options: {
    maxBatch?: number;
    jitterFn?: () => number;
    maxAttempts?: number;
    readGlobalPauseFromDb?: () => Promise<{ found: boolean; paused: boolean }>;
    readRedisAuthorization?: () => Promise<boolean>;
    env?: Record<string, string | undefined>;
    botToken?: string;
    runtimeAuthorized?: boolean;
    disabledCategories?: readonly string[];
    maxAgeMs?: number;
    nowMs?: number;
    isShuttingDown?: boolean;
  } = {}
): Promise<{ delivered: number; retried: number; deadLettered: number; blocked: number; checked: number }> {
  const maxBatch = options.maxBatch ?? 25;
  const maxAttempts = options.maxAttempts ?? 8;
  const jitterFn = options.jitterFn ?? Math.random;
  const envMap = options.env ?? process.env;
  const token = options.botToken ?? envMap.TELEGRAM_BOT_TOKEN?.trim() ?? "";
  const readGlobalPauseFromDb =
    options.readGlobalPauseFromDb ??
    (async () => {
      const rows = await db
        .select()
        .from(botRuntimeState)
        .where(eq(botRuntimeState.key, "telegram_signal_delivery"))
        .limit(1);
      return { found: rows.length > 0, paused: rows[0]?.paused ?? true };
    });

  const due = await db
    .select()
    .from(notificationOutbox)
    .where(and(eq(notificationOutbox.status, "pending"), lte(notificationOutbox.nextAttemptAt, new Date())))
    .orderBy(notificationOutbox.nextAttemptAt)
    .limit(maxBatch);

  let delivered = 0;
  let retried = 0;
  let deadLettered = 0;
  let blocked = 0;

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
      const gateResult = await dispatchTelegramMessageWithGate(
        {
          chatId: item.destination,
          text,
          parseMode: "HTML",
          ...(item.replyToMessageId ? { replyToMessageId: item.replyToMessageId } : {})
        },
        {
          readGlobalPauseFromDb,
          readRedisAuthorization: options.readRedisAuthorization ?? readRedisTelegramAuthorization,
          env: envMap,
          botToken: token,
          chatId: item.destination,
          category: item.eventType,
          runtimeAuthorized: options.runtimeAuthorized ?? (envMap.TELEGRAM_DELIVERY_ENABLED?.trim() === "true"),
          ...(options.disabledCategories ? { disabledCategories: options.disabledCategories } : {}),
          ...(options.maxAgeMs !== undefined ? { maxAgeMs: options.maxAgeMs } : {}),
          ...(options.nowMs !== undefined ? { nowMs: options.nowMs } : {}),
          createdAt: item.createdAt ?? null,
          alreadyDelivered: item.status === "delivered",
          isShuttingDown: options.isShuttingDown ?? false,
          text
        },
        transport
      );

      if (gateResult.blocked) {
        await db
          .update(notificationOutbox)
          .set({
            status: "pending",
            attempts: item.attempts,
            nextAttemptAt: new Date(Date.now() + 60_000),
            lastError: `[gate_blocked] ${gateResult.reason ?? "DISPATCH_DENIED"}`
          })
          .where(eq(notificationOutbox.id, item.id));
        blocked += 1;
        continue;
      }

      resp = gateResult.response!;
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

  return { delivered, retried, deadLettered, blocked, checked: due.length };
}

export async function handleOwnerTelegramCommand(input: {
  chatId: string | number;
  text: string;
  ownerChatId?: string;
  adminIds?: readonly string[];
  transport?: TelegramTransport;
  readRedisAuthorization?: () => Promise<boolean>;
}): Promise<{ handled: boolean; ignored: boolean; replyText?: string; command?: string }> {
  const configuredAdmins = (
    input.adminIds ??
    (process.env.TELEGRAM_ADMIN_IDS ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
  );
  const fallbackOwner = (input.ownerChatId ?? process.env.TELEGRAM_CHAT_ID ?? "").trim();
  const allowedIds = new Set(configuredAdmins.length > 0 ? configuredAdmins : fallbackOwner ? [fallbackOwner] : []);
  const senderId = String(input.chatId).trim();
  if (allowedIds.size === 0 || !allowedIds.has(senderId)) {
    return { handled: false, ignored: true };
  }
  const owner = senderId;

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
    if (process.env.TELEGRAM_DELIVERY_ENABLED?.trim() !== "true") {
      replyText = "<b>Resume Denied</b>\nTELEGRAM_DELIVERY_ENABLED is not explicitly enabled.";
    } else {
      await db
        .insert(botRuntimeState)
        .values({ key: "telegram_signal_delivery", paused: false, updatedBy: `owner:${owner}`, updatedAt: new Date() })
        .onConflictDoUpdate({
          target: botRuntimeState.key,
          set: { paused: false, updatedBy: `owner:${owner}`, updatedAt: new Date() }
        });
      replyText = "<b>Signal Delivery Resumed</b>\nTelegram delivery for eligible signals is active.";
    }
  } else if (cmd === "/status" || cmd === "/health") {
    const [healthRows, runtimeRows, pendingRows] = await Promise.all([
      db.select().from(systemHealth),
      db.select().from(botRuntimeState).where(eq(botRuntimeState.key, "telegram_signal_delivery")).limit(1),
      db.select({ cnt: dsql<number>`count(*)::int` }).from(notificationOutbox).where(eq(notificationOutbox.status, "pending"))
    ]);
    const errCount = healthRows.filter((r) => r.status === "error").length;
    const paused = runtimeRows[0]?.paused ?? true;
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
  } else if (cmd === "/stats" || cmd === "/performance") {
    const rows = await db
      .select()
      .from(signalOutputRecords)
      .where(eq(signalOutputRecords.isSynthetic, false));
    const resolved = rows.filter((r) => r.realizedNetR !== null);
    const totalR = resolved.reduce((acc, r) => acc + Number(r.realizedNetR ?? 0), 0);
    const wins = resolved.filter((r) => Number(r.realizedNetR ?? 0) > 0).length;
    const longs = resolved.filter((r) => r.direction === "LONG");
    const shorts = resolved.filter((r) => r.direction === "SHORT");
    const warn = resolved.length < 30 ? " (LOW SAMPLE n&lt;30)" : "";
    replyText = [
      `<b>Hypothetical Performance${warn}</b>`,
      `• Real Signals: ${rows.length} (resolved: ${resolved.length}, open/pending: ${rows.length - resolved.length})`,
      `• Win Rate: ${resolved.length ? ((wins / resolved.length) * 100).toFixed(1) : "0.0"}%`,
      `• Net R: <code>${totalR >= 0 ? "+" : ""}${totalR.toFixed(2)}R</code>`,
      `• Direction Split: LONG=${longs.length}, SHORT=${shorts.length}`
    ].join("\n");
  } else if (cmd === "/experiments") {
    const exps = await listForwardExperimentsDb().catch(() => []);
    const lines = await Promise.all(
      ["EXP-08-FORWARD-SHADOW-V1", "EXP-09-HTF-A2-BFG-SHADOW-V1", "EXP-10-SWING-1D-DONCHIAN-SHADOW-V1"].map(
        async (id) => {
          const exp = exps.find((e) => e.experimentId === id);
          const assessments = await listExperimentAssessmentsDb(id, 1).catch(() => []);
          const a = assessments[0];
          const state = exp?.state ?? "NOT_REGISTERED";
          const hash = exp?.configurationHash ?? "—";
          const days = a?.uniqueObservationDays ?? 0;
          const status = a?.evidenceQualityStatus ?? "UNKNOWN";
          return `• <code>${id}</code>: ${state} | hash=<code>${hash}</code> | days=${days}/30 | ${status} | Live: NOT_QUALIFIED`;
        }
      )
    );
    replyText = [`<b>Protected Forward Experiments</b>`, ...lines].join("\n");
  } else if (cmd === "/help") {
    replyText = [
      `<b>Signal Engine Telegram Admin Commands</b>`,
      `• <code>/status</code> or <code>/health</code> — System health, pause state &amp; outbox`,
      `• <code>/signals</code> — Latest open candidate signals`,
      `• <code>/performance</code> or <code>/stats</code> — Hypothetical track record`,
      `• <code>/experiments</code> — EXP-08/09/10 monitoring status`,
      `• <code>/strategies</code> — Read-only strategy registry`,
      `• <code>/pause</code> / <code>/resume</code> — Pause or resume signal delivery`,
      `• <code>/help</code> — Show this command list`
    ].join("\n");
  } else {
    replyText = "Unknown command. Available: /status, /signals, /performance, /experiments, /strategies, /pause, /resume, /health, /help";
  }

  if (input.transport) {
    await dispatchTelegramMessageWithGate(
      {
        chatId: owner,
        text: replyText,
        parseMode: "HTML"
      },
      {
        readGlobalPauseFromDb: async () => {
          const rows = await db
            .select()
            .from(botRuntimeState)
            .where(eq(botRuntimeState.key, "telegram_signal_delivery"))
            .limit(1);
          return { found: rows.length > 0, paused: rows[0]?.paused ?? true };
        },
        readRedisAuthorization: input.readRedisAuthorization ?? readRedisTelegramAuthorization,
        botToken: process.env.TELEGRAM_BOT_TOKEN?.trim() ?? "",
        chatId: owner,
        category: "OWNER_COMMAND_REPLY",
        runtimeAuthorized: process.env.TELEGRAM_DELIVERY_ENABLED?.trim() === "true",
        text: replyText
      },
      input.transport
    );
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
