import { describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  dbSymbols: [
    "BTCUSDT", "ETHUSDT", "BNBUSDT", "SOLUSDT", "XRPUSDT", "DOGEUSDT", "ADAUSDT",
    "LINKUSDT", "AVAXUSDT", "LTCUSDT", "DOTUSDT", "TRXUSDT", "SUIUSDT", "NEARUSDT",
    "APTUSDT", "ARBUSDT", "OPUSDT", "UNIUSDT", "BCHUSDT"
  ],
  recorded: [] as Array<{ component: string; status: string; details: Record<string, unknown> }>
}));

vi.mock("@signal-engine/database/system-repository", () => ({
  listEnabledAvailableCryptoSymbols: vi.fn(async () => state.dbSymbols),
  recordHealth: vi.fn(async (component: string, status: string, details: Record<string, unknown>) => {
    state.recorded.push({ component, status, details });
    return { component, status, details };
  })
}));

import { assertCryptoSymbolSync, DEFAULT_CRYPTO_SYMBOLS, diffCryptoSymbolLists, resolveRuntimeCryptoSymbols } from "./symbol-sync.js";

describe("symbol-sync", () => {
  it("resolves all 19 default crypto symbols and always excludes TONUSDT", () => {
    const resolved = resolveRuntimeCryptoSymbols({ CRYPTO_SYMBOLS: `${DEFAULT_CRYPTO_SYMBOLS.join(",")},TONUSDT` });
    expect(resolved).toHaveLength(19);
    expect(resolved).not.toContain("TONUSDT");
  });

  it("detects missing and extra symbols against DB enabled+available list", () => {
    const diff = diffCryptoSymbolLists(["BTCUSDT", "ETHUSDT"], ["BTCUSDT", "ETHUSDT", "SOLUSDT"]);
    expect(diff.inSync).toBe(false);
    expect(diff.missingInRuntime).toEqual(["SOLUSDT"]);
    expect(diff.extraInRuntime).toEqual([]);
  });

  it("passes when runtime and DB symbol sets match exactly", () => {
    const diff = diffCryptoSymbolLists([...DEFAULT_CRYPTO_SYMBOLS], [...DEFAULT_CRYPTO_SYMBOLS]);
    expect(diff.inSync).toBe(true);
    expect(diff.runtimeCount).toBe(19);
    expect(diff.dbCount).toBe(19);
  });

  it("assertCryptoSymbolSync throws loudly on drift and records error health", async () => {
    state.recorded.length = 0;
    await expect(assertCryptoSymbolSync("ingestion", ["BTCUSDT", "ETHUSDT"])).rejects.toThrow(/Crypto symbol drift detected/);
    expect(state.recorded.some((r) => r.component === "config:crypto_symbols:ingestion" && r.status === "error")).toBe(true);
  });

  it("assertCryptoSymbolSync succeeds and records ok health when matched", async () => {
    state.recorded.length = 0;
    const res = await assertCryptoSymbolSync("scanner", [...DEFAULT_CRYPTO_SYMBOLS]);
    expect(res.inSync).toBe(true);
    expect(state.recorded.some((r) => r.component === "config:crypto_symbols:scanner" && r.status === "ok")).toBe(true);
  });
});
