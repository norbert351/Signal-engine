#!/usr/bin/env node
/**
 * Stage 1: Resumable, rate-limited Binance USD-M historical candle collector
 * for all 19 enabled crypto perpetuals across 15m, 1h, 4h, and 1d.
 * Respects TONUSDT disabled status and Twelve Data daily quota protection.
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
  { tf: "1d", targetBars: 305 },
  { tf: "4h", targetBars: 1000 },
  { tf: "1h", targetBars: 1500 },
  { tf: "15m", targetBars: 1500 }
];
const STEP_MS = { "15m": 900_000, "1h": 3_600_000, "4h": 14_400_000, "1d": 86_400_000 };

const OUT_DIR = process.argv[2] ?? "/home/deploy/.gemini/antigravity-cli/brain/b1fdd4ea-f228-4956-95ff-dd558c6baf2b/scratch";
const DATASET_PATH = path.join(OUT_DIR, "full_crypto_19_dataset.json");
const COVERAGE_PATH = path.join(OUT_DIR, "full_market_coverage_report.json");
const CHECKPOINT_PATH = path.join(OUT_DIR, "collect_checkpoint.json");

const delay = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchWindowed(provider, symbol, interval, targetBars, nowMs) {
  const step = STEP_MS[interval];
  const all = [];
  let endMs = nowMs;
  const startFloor = nowMs - targetBars * step;
  while (endMs > startFloor && all.length < targetBars) {
    const chunkStart = Math.max(startFloor, endMs - 1000 * step);
    const rows = await provider.fetchCandlesRange(symbol, interval, chunkStart, endMs);
    if (!rows.length) break;
    all.push(...rows);
    const earliest = Math.min(...rows.map((r) => r.openTime.getTime()));
    if (earliest <= startFloor || earliest >= endMs) break;
    endMs = earliest - 1;
    await delay(120);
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
      try {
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
          provider: "binance_usdm",
          timeframe: tf,
          earliest: candles[0]?.openTime.toISOString() ?? null,
          latest: candles.at(-1)?.closeTime.toISOString() ?? null,
          candles: dq.candleCount,
          missing: dq.missingCandleCount,
          duplicates: dq.duplicateCount,
          invalid: dq.invalidCount,
          completenessPct: dq.completenessPct,
          qualityState: dq.qualityState
        });
        checkpoint.completed[key] = true;
        fs.writeFileSync(CHECKPOINT_PATH, JSON.stringify(checkpoint));
        console.log(`[ok] ${key}: ${dq.candleCount} bars (${dq.qualityState}, ${dq.completenessPct}%)`);
      } catch (err) {
        console.error(`[err] ${key}: ${err instanceof Error ? err.message : String(err)}`);
        checkpoint.coverage.push({
          symbol,
          provider: "binance_usdm",
          timeframe: tf,
          earliest: null,
          latest: null,
          candles: 0,
          missing: 0,
          duplicates: 0,
          invalid: 0,
          completenessPct: 0,
          qualityState: "UNAVAILABLE",
          error: err instanceof Error ? err.message : String(err)
        });
      }
      await delay(150);
    }
  }

  const datasetStr = JSON.stringify(checkpoint.rows);
  const sha256 = crypto.createHash("sha256").update(datasetStr).digest("hex");
  fs.writeFileSync(DATASET_PATH, datasetStr);

  const summary = {
    retrievedAtUtc: new Date(nowMs).toISOString(),
    datasetPath: DATASET_PATH,
    datasetSha256: sha256,
    totalCandles: checkpoint.rows.length,
    cryptoSymbolsCovered: new Set(checkpoint.coverage.filter((c) => c.candles > 0).map((c) => c.symbol)).size,
    tonusdtStatus: "DISABLED_AND_UNAVAILABLE",
    twelveDataQuotaStatus: {
      note: "Twelve Data daily usage 718/800 (safety margin 80); forex/metals backfill skipped to preserve quota",
      symbols: ["EUR_USD", "GBP_USD", "USD_JPY", "EUR_JPY", "XAU_USD"]
    },
    coverage: checkpoint.coverage
  };
  fs.writeFileSync(COVERAGE_PATH, JSON.stringify(summary, null, 2));
  console.log(`Done: ${checkpoint.rows.length} candles, SHA-256=${sha256}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
