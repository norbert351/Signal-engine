import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  dispatchTelegramMessageWithGate,
  evaluateTelegramDispatchAuthorization,
  type TelegramDispatchAuthorizationContext,
  type TelegramGateTransport
} from "./telegram-gate.js";
import { handleOwnerTelegramCommand } from "./telegram-pipeline.js";

function baseValidCtx(): TelegramDispatchAuthorizationContext {
  return {
    readGlobalPauseFromDb: async () => ({ found: true, paused: false }),
    readRedisAuthorization: async () => true,
    env: { TELEGRAM_DELIVERY_ENABLED: "true", NODE_ENV: "staging" },
    botToken: "mock-bot-token",
    chatId: "123456",
    category: "CRYPTO_SIGNAL",
    runtimeAuthorized: true,
    createdAt: Date.now(),
    alreadyDelivered: false,
    isShuttingDown: false,
    text: "<b>Advisory Signal</b>"
  };
}

function walkSourceFiles(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    if (entry === "node_modules" || entry === "dist" || entry === ".git") continue;
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) walkSourceFiles(full, out);
    else if ((full.endsWith(".ts") || full.endsWith(".js")) && !full.endsWith(".spec.ts") && !full.endsWith(".test.ts")) {
      out.push(full);
    }
  }
  return out;
}

describe("Telegram Central Fail-Closed Security Gate & Bypass Prevention", () => {
  it("blocks dispatch when global DB pause is active even if env is enabled", async () => {
    const sendSpy = vi.fn();
    const transport: TelegramGateTransport = { sendMessage: sendSpy };
    const ctx = baseValidCtx();
    ctx.readGlobalPauseFromDb = async () => ({ found: true, paused: true });

    const res = await dispatchTelegramMessageWithGate({ chatId: "123456", text: ctx.text, parseMode: "HTML" }, ctx, transport);
    expect(res).toEqual({ sent: false, blocked: true, reason: "GLOBAL_TELEGRAM_PAUSED" });
    expect(sendSpy).not.toHaveBeenCalled();
  });

  it.each([
    ["env disabled", (c: TelegramDispatchAuthorizationContext) => { c.env = { TELEGRAM_DELIVERY_ENABLED: "false", NODE_ENV: "staging" }; }, "TELEGRAM_DELIVERY_ENV_DISABLED"],
    ["env absent", (c: TelegramDispatchAuthorizationContext) => { c.env = { NODE_ENV: "staging" }; }, "TELEGRAM_DELIVERY_ENV_DISABLED"],
    ["env invalid node_env", (c: TelegramDispatchAuthorizationContext) => { c.env = { TELEGRAM_DELIVERY_ENABLED: "true", NODE_ENV: "unknown" }; }, "ENVIRONMENT_NOT_AUTHORIZED"],
    ["db record missing", (c: TelegramDispatchAuthorizationContext) => { c.readGlobalPauseFromDb = async () => ({ found: false, paused: false }); }, "GLOBAL_PAUSE_RECORD_MISSING"],
    ["db unavailable", (c: TelegramDispatchAuthorizationContext) => { c.readGlobalPauseFromDb = async () => { throw new Error("conn refused"); }; }, "GLOBAL_PAUSE_DB_UNAVAILABLE"],
    ["runtime auth missing", (c: TelegramDispatchAuthorizationContext) => { c.runtimeAuthorized = undefined; }, "RUNTIME_AUTH_MISSING"],
    ["runtime auth denied", (c: TelegramDispatchAuthorizationContext) => { c.runtimeAuthorized = false; }, "RUNTIME_AUTH_DENIED"],
    ["redis auth missing", (c: TelegramDispatchAuthorizationContext) => { c.readRedisAuthorization = undefined; }, "REDIS_AUTH_UNAVAILABLE"],
    ["redis auth unavailable", (c: TelegramDispatchAuthorizationContext) => { c.readRedisAuthorization = async () => { throw new Error("redis down"); }; }, "REDIS_AUTH_UNAVAILABLE"],
    ["redis auth denied", (c: TelegramDispatchAuthorizationContext) => { c.readRedisAuthorization = async () => false; }, "REDIS_AUTH_DENIED"],
    ["invalid bot config", (c: TelegramDispatchAuthorizationContext) => { c.botToken = ""; }, "INVALID_BOT_CONFIG"],
    ["category disabled", (c: TelegramDispatchAuthorizationContext) => { c.disabledCategories = ["CRYPTO_SIGNAL"]; }, "CATEGORY_DISABLED"],
    ["stale request", (c: TelegramDispatchAuthorizationContext) => { c.createdAt = Date.now() - 48 * 3600_000; }, "STALE_DISPATCH_REQUEST"],
    ["duplicate dispatch", (c: TelegramDispatchAuthorizationContext) => { c.alreadyDelivered = true; }, "DUPLICATE_DISPATCH"],
    ["system shutting down", (c: TelegramDispatchAuthorizationContext) => { c.isShuttingDown = true; }, "SYSTEM_SHUTTING_DOWN"],
    ["unsafe secret content", (c: TelegramDispatchAuthorizationContext) => { c.text = "https://api.telegram.org/bot123456:SECRET_TOKEN_ABC/sendMessage"; }, "UNSAFE_OR_EMPTY_MESSAGE"]
  ])("fails closed on %s", async (_label, mutate, expectedReason) => {
    const sendSpy = vi.fn();
    const transport: TelegramGateTransport = { sendMessage: sendSpy };
    const ctx = baseValidCtx();
    mutate(ctx);

    const res = await dispatchTelegramMessageWithGate({ chatId: "123456", text: ctx.text, parseMode: "HTML" }, ctx, transport);
    expect(res.sent).toBe(false);
    expect(res.blocked).toBe(true);
    expect(res.reason).toBe(expectedReason);
    expect(sendSpy).not.toHaveBeenCalled();
  });

  it("allows mocked dispatch only when all 8 authorization conditions pass", async () => {
    const sendSpy = vi.fn().mockResolvedValue({ ok: true, statusCode: 200, messageId: "mock-1" });
    const transport: TelegramGateTransport = { sendMessage: sendSpy };
    const ctx = baseValidCtx();

    const res = await dispatchTelegramMessageWithGate({ chatId: "123456", text: ctx.text, parseMode: "HTML" }, ctx, transport);
    expect(res.sent).toBe(true);
    expect(res.blocked).toBe(false);
    expect(sendSpy).toHaveBeenCalledTimes(1);
  });

  it("denies /resume owner command when TELEGRAM_DELIVERY_ENABLED is not true", async () => {
    const prev = process.env.TELEGRAM_DELIVERY_ENABLED;
    delete process.env.TELEGRAM_DELIVERY_ENABLED;
    try {
      const sendSpy = vi.fn();
      const res = await handleOwnerTelegramCommand({
        chatId: "999000",
        ownerChatId: "999000",
        text: "/resume",
        transport: { sendMessage: sendSpy }
      });
      expect(res.handled).toBe(true);
      expect(res.replyText).toContain("Resume Denied");
      expect(sendSpy).not.toHaveBeenCalled();

      const help = await handleOwnerTelegramCommand({
        chatId: "888000",
        adminIds: ["888000"],
        text: "/help"
      });
      expect(help.handled).toBe(true);
      expect(help.replyText).toContain("/experiments");
      expect(help.replyText).toContain("/performance");

      const unauth = await handleOwnerTelegramCommand({
        chatId: "111222",
        adminIds: ["888000"],
        text: "/pause"
      });
      expect(unauth).toEqual({ handled: false, ignored: true });
    } finally {
      if (prev !== undefined) process.env.TELEGRAM_DELIVERY_ENABLED = prev;
    }
  });

  it("architecture check: only apps/worker/src/telegram-gate.ts references api.telegram.org in production source", () => {
    const repoRoot = resolve(process.cwd(), "../..");
    const files = [
      ...walkSourceFiles(join(repoRoot, "apps")),
      ...walkSourceFiles(join(repoRoot, "packages"))
    ];
    const hits = files
      .filter((f) => readFileSync(f, "utf8").includes("api.telegram.org"))
      .map((f) => f.replace(`${repoRoot}/`, ""));
    expect(hits).toEqual(["apps/worker/src/telegram-gate.ts"]);
  });
});
