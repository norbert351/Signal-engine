/**
 * Isolated Forward Shadow Cycle Runner (EXP-08-FORWARD-SHADOW-V1).
 * Safety:
 * - Never auto-starts; exits cleanly unless DB experiment state === "RUNNING".
 * - Uses Binance USD-M public /fapi/v1/klines only (0 Twelve Data credits, 0 exchange credentials).
 * - Never modifies strategy_configs or the 37 preserved production shadow_signal_evaluations.
 */
import fs from "node:fs";
import path from "node:path";
import {
  EXP08_FORWARD_EXPERIMENT_ID,
  EXP08_FROZEN_CONFIG_HASH,
  EXP08_FROZEN_SPEC,
  EXP08_STRATEGY_REFERENCE,
  evaluateFrozenExp08OnLatestBar
} from "../packages/core/dist/forward-shadow-engine.js";
import {
  appendForwardAuditLogDb,
  getForwardExperimentDb,
  insertForwardSignalIdempotentDb,
  sql,
  upsertForwardExperimentDb
} from "../packages/database/dist/index.js";

const ACTIVE_SYMBOLS = [
  "ADAUSDT", "APTUSDT", "ARBUSDT", "AVAXUSDT", "BCHUSDT",
  "BNBUSDT", "BTCUSDT", "DOGEUSDT", "DOTUSDT", "ETHUSDT",
  "LINKUSDT", "LTCUSDT", "NEARUSDT", "OPUSDT", "SOLUSDT",
  "SUIUSDT", "TRXUSDT", "UNIUSDT", "XRPUSDT"
];

const LOCK_FILE = "/tmp/exp08-forward-shadow-v1.lock";

async function fetchPublicBinance1h(symbol, limit = 160) {
  const url = `https://fapi.binance.com/fapi/v1/klines?symbol=${symbol}&interval=1h&limit=${limit}`;
  const resp = await fetch(url, { headers: { "User-Agent": "SignalEngineForwardResearch/1.0" } });
  if (!resp.ok) throw new Error(`Binance klines HTTP ${resp.status} for ${symbol}`);
  const rows = await resp.json();
  const now = Date.now();
  return rows.map((r) => ({
    openTime: Number(r[0]),
    open: Number(r[1]),
    high: Number(r[2]),
    low: Number(r[3]),
    close: Number(r[4]),
    volume: Number(r[5]),
    closeTime: Number(r[6]),
    complete: Number(r[6]) <= now
  }));
}

async function main() {
  if (fs.existsSync(LOCK_FILE)) {
    console.log("Lock file present; skipping concurrent invocation.");
    await sql.end();
    return;
  }
  fs.writeFileSync(LOCK_FILE, String(process.pid));

  try {
    let exp = await getForwardExperimentDb(EXP08_FORWARD_EXPERIMENT_ID);
    if (!exp) {
      exp = await upsertForwardExperimentDb({
        experimentId: EXP08_FORWARD_EXPERIMENT_ID,
        experimentVersion: "1.0.0",
        strategyReference: EXP08_STRATEGY_REFERENCE,
        configurationHash: EXP08_FROZEN_CONFIG_HASH,
        state: "READY",
        config: EXP08_FROZEN_SPEC,
        checkpoint: { lastProcessedCloseMs: 0 }
      });
      await appendForwardAuditLogDb({
        researchExperimentId: EXP08_FORWARD_EXPERIMENT_ID,
        eventType: "INITIALIZED",
        previousState: null,
        newState: "READY",
        reason: "Initialized isolated forward shadow experiment in READY state (owner start required)."
      });
    }

    if (exp.state !== "RUNNING") {
      console.log(`Experiment ${exp.experimentId} state=${exp.state} (not RUNNING). No forward observations collected.`);
      return;
    }

    if (exp.configurationHash !== EXP08_FROZEN_CONFIG_HASH) {
      await appendForwardAuditLogDb({
        researchExperimentId: EXP08_FORWARD_EXPERIMENT_ID,
        eventType: "CONFIG_HASH_MISMATCH",
        previousState: exp.state,
        newState: "DEGRADED",
        reason: `Expected ${EXP08_FROZEN_CONFIG_HASH}, got ${exp.configurationHash}`
      });
      throw new Error("Configuration hash mismatch");
    }

    const nowMs = Date.now();
    const expStartedAtMs = exp.startedAt ? new Date(exp.startedAt).getTime() : nowMs;
    const btcCandles = await fetchPublicBinance1h("BTCUSDT", 160);

    let signalsInserted = 0;
    for (const sym of ACTIVE_SYMBOLS) {
      const candles = sym === "BTCUSDT" ? btcCandles : await fetchPublicBinance1h(sym, 160);
      const { audit, signal, skipReason } = evaluateFrozenExp08OnLatestBar({
        symbol: sym,
        candles,
        btcCandles,
        configurationHash: exp.configurationHash,
        experimentStartedAtMs: expStartedAtMs,
        nowMs
      });

      if (!signal) {
        if (skipReason && skipReason !== "NO_ELIGIBLE_FORWARD_BAR") {
          console.log(`[${sym}] skipped: ${skipReason} (${audit.state})`);
        }
        continue;
      }

      const inserted = await insertForwardSignalIdempotentDb({
        signalKey: signal.signalKey,
        researchExperimentId: EXP08_FORWARD_EXPERIMENT_ID,
        configurationHash: signal.configurationHash,
        datasetOrStreamIdentity: "binance_usdm_public_klines_1h",
        instrument: signal.symbol,
        timeframe: signal.timeframe,
        eventId: signal.eventKey,
        clusterId: `pending_cluster_${signal.candleCloseTimestamp}`,
        regimeSnapshotId: signal.regimeSnapshotId,
        transitionId: signal.transitionId,
        evaluationTimestamp: new Date(signal.evaluationTimestamp),
        candleOpenTimestamp: new Date(signal.candleOpenTimestamp),
        candleCloseTimestamp: new Date(signal.candleCloseTimestamp),
        ingestionTimestamp: new Date(nowMs),
        processingTimestamp: new Date(),
        dataQualityState: audit.state,
        decision: "ACCEPTED",
        entryPrice: String(signal.entryPrice),
        stopLossPrice: String(signal.stopLossPrice),
        targetPrice: String(signal.targetPrice),
        costModel: EXP08_FROZEN_SPEC.costModel,
        outcomeStatus: "PENDING_OUTCOME",
        reconciliationStatus: "PENDING",
        metadata: { shockFeatures: signal.shockFeatures }
      });
      if (inserted) signalsInserted += 1;
    }

    await upsertForwardExperimentDb({
      ...exp,
      lastIngestionAt: new Date(nowMs),
      lastEvaluationAt: new Date(),
      checkpoint: { lastProcessedCloseMs: nowMs }
    });
    console.log(`Forward cycle complete: ${signalsInserted} new signals recorded.`);
  } finally {
    if (fs.existsSync(LOCK_FILE)) fs.unlinkSync(LOCK_FILE);
    await sql.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
