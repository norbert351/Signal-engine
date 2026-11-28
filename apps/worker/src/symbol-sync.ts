import { listEnabledAvailableCryptoSymbols, recordHealth } from "@signal-engine/database/system-repository";

export const DEFAULT_CRYPTO_SYMBOLS = [
  "BTCUSDT",
  "ETHUSDT",
  "BNBUSDT",
  "SOLUSDT",
  "XRPUSDT",
  "DOGEUSDT",
  "ADAUSDT",
  "LINKUSDT",
  "AVAXUSDT",
  "LTCUSDT",
  "DOTUSDT",
  "TRXUSDT",
  "SUIUSDT",
  "NEARUSDT",
  "APTUSDT",
  "ARBUSDT",
  "OPUSDT",
  "UNIUSDT",
  "BCHUSDT"
] as const;

export function resolveRuntimeCryptoSymbols(env: NodeJS.ProcessEnv = process.env): string[] {
  const raw = env.CRYPTO_SYMBOLS ?? DEFAULT_CRYPTO_SYMBOLS.join(",");
  return raw
    .split(",")
    .map((value) => value.trim().toUpperCase())
    .filter((value) => Boolean(value) && value !== "TONUSDT");
}

export function diffCryptoSymbolLists(runtimeSymbols: string[], dbSymbols: string[]) {
  const runtimeSet = new Set(runtimeSymbols.map((s) => s.trim().toUpperCase()).filter(Boolean));
  const dbSet = new Set(dbSymbols.map((s) => s.trim().toUpperCase()).filter(Boolean));
  const tonPresent = runtimeSet.has("TONUSDT") || dbSet.has("TONUSDT");
  const missingInRuntime = [...dbSet].filter((s) => !runtimeSet.has(s)).sort();
  const extraInRuntime = [...runtimeSet].filter((s) => !dbSet.has(s)).sort();
  const inSync = !tonPresent && missingInRuntime.length === 0 && extraInRuntime.length === 0 && dbSet.size > 0;
  return {
    inSync,
    tonPresent,
    runtimeCount: runtimeSet.size,
    dbCount: dbSet.size,
    missingInRuntime,
    extraInRuntime,
    runtimeSymbols: [...runtimeSet].sort(),
    dbSymbols: [...dbSet].sort()
  };
}

export async function assertCryptoSymbolSync(role: string, runtimeSymbols = resolveRuntimeCryptoSymbols()) {
  const dbSymbols = await listEnabledAvailableCryptoSymbols();
  const diff = diffCryptoSymbolLists(runtimeSymbols, dbSymbols);
  const status = diff.inSync ? "ok" : "error";
  const details = {
    role,
    inSync: diff.inSync,
    tonPresent: diff.tonPresent,
    runtimeCount: diff.runtimeCount,
    dbCount: diff.dbCount,
    missingInRuntime: diff.missingInRuntime,
    extraInRuntime: diff.extraInRuntime,
    symbols: diff.runtimeSymbols
  };
  await recordHealth(`config:crypto_symbols:${role}`, status, details).catch(() => undefined);
  await recordHealth("config:crypto_symbols", status, details).catch(() => undefined);
  if (!diff.inSync) {
    throw new Error(
      `Crypto symbol drift detected for role=${role}: missing=[${diff.missingInRuntime.join(",")}] extra=[${diff.extraInRuntime.join(",")}] tonPresent=${String(diff.tonPresent)}`
    );
  }
  return diff;
}
