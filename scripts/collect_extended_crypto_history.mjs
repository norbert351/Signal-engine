#!/usr/bin/env node
/**
 * Stage 1: Collect extended 365-day Binance USD-M historical candles
 * for all 19 enabled crypto perpetuals (preserving full_crypto_19_dataset.json untouched).
 * Zero Twelve Data credits used; TONUSDT remains excluded.
 */
import fs from "node:fs";
import crypto from "node:crypto";
import path from "node:path";
import { BinanceUsdMProvider, assessMarketDataQuality, normalizeCandles } from "../packages/market-data/dist/index.js";

const CRYPTO_SYMBOLS = [
  "BTCUSDT", "ETHUSDT", "BNBUSDT", "SOLUSDT", "XRPUSDT",
  "DOGEUSDT", "ADAUSDT", "LINKUSDT", "AVAXUSDT", "LTCUSDT",
  "DOTUSDT", "TRXUSDT", "SUIUSDT", "NEARUSDT", "APTUSDT",
  "ARBUSDT", "OPUSDT", "UNIUSDT", "BCHUSDT"
];

const TIMEFRAMES = [
  { tf: "1d", targetBars: 420 },
  { tf: "4h", targetBars: 2520 },
  { tf: "1h", targetBars: 8760 },
  { tf: "15m", targetBars: 4320 }
];

const STEP_MS = { "15m": 900_000, "1h": 3_600_000, "4h": 14_400_000, "1d": 86_400_000 };
const OUT_DIR = process.argv[2] ?? "/home/deploy/.gemini/antigravity-cli/brain/9a3de71a-4dbc-400b-92c5-43953cbe9c3a/scratch";
const DATASET_PATH = path.join(OUT_DIR, "extended_crypto_19_dataset_v2.json");
const COVERAGE_PATH = path.join(OUT_DIR, "extended_crypto_19_coverage_v2.json");
const CHECKPOINT_PATH = path.join(OUT_DIR, "extended_collect_checkpoint.json");

const delay = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchWindowed(provider, symbol, interval, targetBars, nowMs) {
  const step = STEP_MS[interval];
  const all = [];
  let endMs = nowMs;
  const startFloor = nowMs - targetBars * step;
  while (endMs > startFloor && all.length < targetBars) {
    const chunkStart = Math.max(startFloor, endMs - 1000 * step);
    let rows = [];
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        rows = await provider.fetchCandlesRange(symbol, interval, chunkStart, endMs);
        break;
      } catch (err) {
        if (attempt === 3) throw err;
        await delay(500 * attempt);
      }
    }
    if (!rows.length) break;
    all.push(...rows);
    const earliest = Math.min(...rows.map((r) => r.openTime.getTime()));
    if (earliest <= startFloor || earliest >= endMs) break;
    endMs = earliest - 1;
    await delay(100);
  }
  return normalizeCandles(all).filter((c) => c.complete);
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const provider = new BinanceUsdMProvider();
  const nowMs = Date.now();
  const checkpoint = fs.existsSync(CHECKPOINT_PATH)
    ? JSON.parse(fs.readFileSync(CHECKPOINT_PATH, "utf8"))
    : { completed: {}, rows: [], coverage: [] };

  for (const symbol of CRYPTO_SYMBOLS) {
    for (const { tf, targetBars } of TIMEFRAMES) {
      const key = `${symbol}|${tf}`;
      if (checkpoint.completed[key]) continue;
      const candles = await fetchWindowed(provider, symbol, tf, targetBars, nowMs);
      const dq = assessMarketDataQuality({
        symbol,
        provider: "binance_usdm",
        market: "crypto_perpetual",
        timeframe: tf,
        candles,
        now: new Date(nowMs)
      });
      for (const c of candles) {
        checkpoint.rows.push({
          symbol,
          timeframe: tf,
          open_ms: c.openTime.getTime(),
          close_ms: c.closeTime.getTime(),
          open: Number(c.open),
          high: Number(c.high),
          low: Number(c.low),
          close: Number(c.close),
          volume: Number(c.volume ?? 0)
        });
      }
      checkpoint.coverage.push({
        symbol,
        timeframe: tf,
        earliest: candles[0]?.openTime.toISOString() ?? null,
        latest: candles.at(-1)?.closeTime.toISOString() ?? null,
        candles: dq.candleCount,
        expected: targetBars,
        missing: dq.missingCandleCount,
        duplicates: dq.duplicateCount,
        invalid: dq.invalidCount,
        completenessPct: dq.completenessPct,
        qualityState: dq.qualityState
      });
      checkpoint.completed[key] = true;
      fs.writeFileSync(CHECKPOINT_PATH, JSON.stringify(checkpoint));
      console.log(`[ok] ${key}: ${dq.candleCount}/${targetBars} bars (${dq.qualityState})`);
      await delay(100);
    }
  }

  const datasetStr = JSON.stringify(checkpoint.rows);
  const sha256 = crypto.createHash("sha256").update(datasetStr).digest("hex");
  fs.writeFileSync(DATASET_PATH, datasetStr);
  fs.writeFileSync(
    COVERAGE_PATH,
    JSON.stringify(
      {
        datasetId: "extended-crypto-19-v2",
        provider: "binance_usdm",
        retrievedAtUtc: new Date(nowMs).toISOString(),
        datasetPath: DATASET_PATH,
        datasetSha256: sha256,
        totalCandles: checkpoint.rows.length,
        symbols: CRYPTO_SYMBOLS,
        timeframes: TIMEFRAMES.map((t) => t.tf),
        tonusdtStatus: "DISABLED_AND_UNAVAILABLE",
        twelveDataCreditsUsed: 0,
        coverage: checkpoint.coverage
      },
      null,
      2
    )
  );
  console.log(`Done: ${checkpoint.rows.length} candles, SHA-256=${sha256}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
