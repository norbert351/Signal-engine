import { redactSecretsFromText } from "./format.js";

export type TelegramDispatchRejectionReason =
  | "GLOBAL_TELEGRAM_PAUSED"
  | "GLOBAL_PAUSE_RECORD_MISSING"
  | "GLOBAL_PAUSE_DB_UNAVAILABLE"
  | "TELEGRAM_DELIVERY_ENV_DISABLED"
  | "ENVIRONMENT_NOT_AUTHORIZED"
  | "RUNTIME_AUTH_MISSING"
  | "RUNTIME_AUTH_DENIED"
  | "REDIS_AUTH_UNAVAILABLE"
  | "REDIS_AUTH_DENIED"
  | "INVALID_BOT_CONFIG"
  | "CATEGORY_DISABLED"
  | "UNSAFE_OR_EMPTY_MESSAGE"
  | "STALE_DISPATCH_REQUEST"
  | "DUPLICATE_DISPATCH"
  | "SYSTEM_SHUTTING_DOWN";

export type TelegramGateSendRequest = {
  chatId: string;
  text: string;
  parseMode: "HTML";
  replyToMessageId?: string;
};

export type TelegramGateSendResponse = {
  ok: boolean;
  statusCode: number;
  messageId?: string;
  retryAfterSeconds?: number;
  description?: string;
};

export type TelegramGateTransport = {
  sendMessage(req: TelegramGateSendRequest): Promise<TelegramGateSendResponse>;
};

export type TelegramDispatchAuthorizationContext = {
  readGlobalPauseFromDb: () => Promise<{ found: boolean; paused: boolean }>;
  readRedisAuthorization?: () => Promise<boolean>;
  env?: Record<string, string | undefined>;
  botToken?: string;
  chatId?: string;
  category?: string;
  permittedCategories?: readonly string[];
  disabledCategories?: readonly string[];
  runtimeAuthorized?: boolean;
  authorizedEnvironments?: readonly string[];
  createdAt?: Date | number | null;
  maxAgeMs?: number;
  nowMs?: number;
  alreadyDelivered?: boolean;
  isShuttingDown?: boolean;
  text: string;
};

export type TelegramDispatchAuthorizationResult = {
  allowed: boolean;
  reason?: TelegramDispatchRejectionReason;
  effectivePaused: boolean;
};

const DEFAULT_PERMITTED_CATEGORIES = new Set([
  "CRYPTO_SIGNAL",
  "SYNTHETIC_TEST_SIGNAL",
  "LIFECYCLE_ACTIVE",
  "LIFECYCLE_TP1_HIT",
  "LIFECYCLE_TP2_HIT",
  "LIFECYCLE_STOP_LOSS_HIT",
  "LIFECYCLE_EXPIRED",
  "LIFECYCLE_AMBIGUOUS_OUTCOME",
  "OWNER_COMMAND_REPLY",
  "TEST_NOTIFICATION",
  "OPS_ALERT",
  "SYSTEM_ALERT",
  "ACTIVE",
  "STOP_LOSS_HIT",
  "TP1_HIT",
  "TP2_HIT",
  "EXPIRED"
]);

/**
 * Authoritative fail-closed Telegram dispatch gate.
 * Every dispatch path must pass through this check at actual delivery time.
 * Default is ALWAYS deny on missing, invalid, stale, or unavailable inputs.
 */
export async function evaluateTelegramDispatchAuthorization(
  ctx: TelegramDispatchAuthorizationContext
): Promise<TelegramDispatchAuthorizationResult> {
  if (ctx.isShuttingDown) {
    return { allowed: false, reason: "SYSTEM_SHUTTING_DOWN", effectivePaused: true };
  }

  // 1. Global DB pause ALWAYS overrides any lower-level enablement or stale cache.
  let dbState: { found: boolean; paused: boolean };
  try {
    dbState = await ctx.readGlobalPauseFromDb();
  } catch {
    return { allowed: false, reason: "GLOBAL_PAUSE_DB_UNAVAILABLE", effectivePaused: true };
  }

  if (!dbState.found) {
    return { allowed: false, reason: "GLOBAL_PAUSE_RECORD_MISSING", effectivePaused: true };
  }
  if (dbState.paused !== false) {
    return { allowed: false, reason: "GLOBAL_TELEGRAM_PAUSED", effectivePaused: true };
  }

  // 2. Explicit environment enable flag required ("true" only; absent/invalid -> deny).
  const envMap = ctx.env ?? process.env;
  if (envMap.TELEGRAM_DELIVERY_ENABLED?.trim() !== "true") {
    return { allowed: false, reason: "TELEGRAM_DELIVERY_ENV_DISABLED", effectivePaused: true };
  }

  // 3. Explicit environment allowlist check.
  const allowedEnvs = ctx.authorizedEnvironments ?? ["staging", "test", "production"];
  const currentEnv = (envMap.NODE_ENV ?? "").trim();
  if (!currentEnv || !allowedEnvs.includes(currentEnv)) {
    return { allowed: false, reason: "ENVIRONMENT_NOT_AUTHORIZED", effectivePaused: true };
  }

  // 4. Runtime authorization check.
  if (ctx.runtimeAuthorized === undefined) {
    return { allowed: false, reason: "RUNTIME_AUTH_MISSING", effectivePaused: true };
  }
  if (ctx.runtimeAuthorized !== true) {
    return { allowed: false, reason: "RUNTIME_AUTH_DENIED", effectivePaused: true };
  }

  // 5. Mandatory Redis authorization check (fail-closed on missing, error, or false).
  if (!ctx.readRedisAuthorization) {
    return { allowed: false, reason: "REDIS_AUTH_UNAVAILABLE", effectivePaused: true };
  }
  let redisOk = false;
  try {
    redisOk = await ctx.readRedisAuthorization();
  } catch {
    return { allowed: false, reason: "REDIS_AUTH_UNAVAILABLE", effectivePaused: true };
  }
  if (redisOk !== true) {
    return { allowed: false, reason: "REDIS_AUTH_DENIED", effectivePaused: true };
  }

  // 6. Bot configuration validity.
  if (!ctx.botToken?.trim() || !ctx.chatId?.trim()) {
    return { allowed: false, reason: "INVALID_BOT_CONFIG", effectivePaused: true };
  }

  // 7. Message category check.
  const cat = (ctx.category ?? "").trim();
  const permitted = ctx.permittedCategories ? new Set(ctx.permittedCategories) : DEFAULT_PERMITTED_CATEGORIES;
  const disabled = new Set(ctx.disabledCategories ?? []);
  if (!cat || !permitted.has(cat) || disabled.has(cat)) {
    return { allowed: false, reason: "CATEGORY_DISABLED", effectivePaused: true };
  }

  // 8. Duplicate / stale / safety validation.
  if (ctx.alreadyDelivered) {
    return { allowed: false, reason: "DUPLICATE_DISPATCH", effectivePaused: false };
  }

  if (ctx.createdAt !== undefined && ctx.createdAt !== null) {
    const createdMs = ctx.createdAt instanceof Date ? ctx.createdAt.getTime() : Number(ctx.createdAt);
    const nowMs = ctx.nowMs ?? Date.now();
    const maxAgeMs = ctx.maxAgeMs ?? 24 * 3600_000;
    if (!Number.isFinite(createdMs) || nowMs - createdMs > maxAgeMs) {
      return { allowed: false, reason: "STALE_DISPATCH_REQUEST", effectivePaused: false };
    }
  }

  const trimmed = ctx.text.trim();
  if (!trimmed || trimmed.length > 4096 || redactSecretsFromText(trimmed) !== trimmed) {
    return { allowed: false, reason: "UNSAFE_OR_EMPTY_MESSAGE", effectivePaused: false };
  }

  return { allowed: true, effectivePaused: false };
}

export async function dispatchTelegramMessageWithGate(
  request: TelegramGateSendRequest,
  authCtx: TelegramDispatchAuthorizationContext,
  transport: TelegramGateTransport
): Promise<{
  sent: boolean;
  blocked: boolean;
  reason?: TelegramDispatchRejectionReason;
  response?: TelegramGateSendResponse;
}> {
  const auth = await evaluateTelegramDispatchAuthorization(authCtx);
  if (!auth.allowed) {
    return { sent: false, blocked: true, ...(auth.reason ? { reason: auth.reason } : {}) };
  }
  const response = await transport.sendMessage(request);
  return { sent: response.ok, blocked: false, response };
}

/**
 * Sole authoritative HTTP Telegram transport in the codebase.
 * Only invoked after dispatchTelegramMessageWithGate authorizes delivery.
 */
export function createAuthoritativeHttpTelegramTransport(token: string): TelegramGateTransport {
  return {
    async sendMessage(req: TelegramGateSendRequest): Promise<TelegramGateSendResponse> {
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
