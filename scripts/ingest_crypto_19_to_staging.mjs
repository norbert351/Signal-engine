#!/usr/bin/env node
/**
 * Idempotently ingests the verified 19-symbol crypto dataset (full_crypto_19_dataset.json)
 * into signal_engine_staging.market_candles without making any external API requests.
 */
import fs from "node:fs";
import { ensureInstrument, persistNormalizedCandles } from "../packages/database/dist/ingestion-repository.js";
import { sql } from "../packages/database/dist/index.js";

const DATASET_PATH =
  process.argv[2] ??
  "/home/deploy/.gemini/antigravity-cli/brain/b1fdd4ea-f228-4956-95ff-dd558c6baf2b/scratch/full_crypto_19_dataset.json";

async function main() {
  const raw = JSON.parse(fs.readFileSync(DATASET_PATH, "utf8"));
  const rows = Array.isArray(raw) ? raw : Array.isArray(raw.rows) ? raw.rows : [];
  if (!rows.length) throw new Error(`No candle rows found in ${DATASET_PATH}`);

  const bySymbol = new Map();
  for (const r of rows) {
    if (!bySymbol.has(r.symbol)) bySymbol.set(r.symbol, []);
    bySymbol.get(r.symbol).push(r);
  }

  let totalInserted = 0;
  for (const [symbol, symRows] of bySymbol.entries()) {
    if (symbol === "TONUSDT") continue; // Safety: TONUSDT remains disabled and unavailable
    const inst = await ensureInstrument("binance_usdm", "crypto_perpetual", symbol, { available: true });
    const BATCH = 1000;
    let symInserted = 0;
    for (let i = 0; i < symRows.length; i += BATCH) {
      const chunk = symRows.slice(i, i + BATCH).map((c) => ({
        interval: c.timeframe,
        openTime: new Date(c.open_ms),
        closeTime: new Date(c.close_ms),
        open: String(c.open),
        high: String(c.high),
        low: String(c.low),
        close: String(c.close),
        volume: String(c.volume ?? 0),
        complete: true
      }));
      symInserted += await persistNormalizedCandles(inst.id, "binance_usdm", chunk);
    }
    totalInserted += symInserted;
    console.log(`[ok] ${symbol}: ${symRows.length} processed, ${symInserted} newly inserted`);
  }
  console.log(`Done. Total newly inserted rows: ${totalInserted}`);
  await sql.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
