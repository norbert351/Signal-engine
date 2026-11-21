/**
 * Isolated Forward Shadow Cycle Runner (EXP-08-FORWARD-SHADOW-V1).
 * Safety:
 * - Never auto-starts; exits cleanly unless DB experiment state === "RUNNING".
 * - Uses Binance USD-M public /fapi/v1/klines only (0 Twelve Data credits, 0 exchange credentials).
 * - Never modifies strategy_configs or the 37 preserved production shadow_signal_evaluations.
 */
import fs from "node:fs";
import {
  EXP08_FORWARD_EXPERIMENT_ID,
  EXP08_FROZEN_CONFIG_HASH,
  EXP08_FROZEN_SPEC,
  EXP08_STRATEGY_REFERENCE,
  clusterForwardSignals,
  evaluateFrozenExp08OnLatestBar,
  resolveForwardOutcomeV3
} from "../packages/core/dist/forward-shadow-engine.js";
import {
  appendForwardAuditLogDb,
  getForwardExperimentDb,
  insertForwardSignalIdempotentDb,
  listForwardSignalsDb,
  listPendingForwardSignalsDb,
  sql,
  updateForwardSignalOutcomeDb,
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
    const candlesBySym = new Map([["BTCUSDT", btcCandles]]);
    for (const sym of ACTIVE_SYMBOLS) {
      if (sym !== "BTCUSDT") {
        candlesBySym.set(sym, await fetchPublicBinance1h(sym, 160));
      }
    }

    // 1. Evaluate frozen EXP-08 on latest finalized 1h bar per symbol
    const generated = [];
    for (const sym of ACTIVE_SYMBOLS) {
      const candles = candlesBySym.get(sym) ?? [];
      const { audit, signal, skipReason } = evaluateFrozenExp08OnLatestBar({
        symbol: sym,
        candles,
        btcCandles,
        configurationHash: exp.configurationHash,
        experimentStartedAtMs: expStartedAtMs,
        nowMs
      });
      if (signal) generated.push({ signal, auditState: audit.state });
      else if (skipReason && skipReason !== "NO_ELIGIBLE_FORWARD_BAR") {
        console.log(`[${sym}] skipped: ${skipReason} (${audit.state})`);
      }
    }

    // 2. Causal cluster assignment & EXP-08 cluster-risk gating against currently open forward positions
    const existingSignals = await listForwardSignalsDb(EXP08_FORWARD_EXPERIMENT_ID, 200);
    const openSignals = existingSignals.filter((s) => s.decision === "ACCEPTED" && s.outcomeStatus === "PENDING_OUTCOME");
    const { eventToClusterId } = clusterForwardSignals(generated.map((g) => g.signal));

    let signalsInserted = 0;
    for (const { signal, auditState } of generated) {
      const clusterId = eventToClusterId.get(signal.eventKey) ?? signal.eventKey;
      const openInSym = openSignals.some((o) => o.instrument === signal.symbol);
      const openInCluster = openSignals.filter((o) => o.clusterId === clusterId);
      const usedClusterR = openInCluster.reduce((s, o) => s + Number(o.hypotheticalInitialRiskPct) / EXP08_FROZEN_SPEC.baseRiskPerTradePct, 0);
      const volScale = Math.max(
        EXP08_FROZEN_SPEC.minVolScale,
        Math.min(EXP08_FROZEN_SPEC.maxVolScale, EXP08_FROZEN_SPEC.baselineAtrPct / Math.max(0.01, signal.entryAtrPct))
      );
      const riskPct = Number((EXP08_FROZEN_SPEC.baseRiskPerTradePct * volScale).toFixed(4));

      let decision = "ACCEPTED";
      let rejectionReason = null;
      if (openSignals.length >= EXP08_FROZEN_SPEC.maxConcurrentPositions) {
        decision = "REJECTED";
        rejectionReason = "max_concurrent_positions";
      } else if (openInSym) {
        decision = "REJECTED";
        rejectionReason = "one_per_symbol";
      } else if (openInCluster.length >= EXP08_FROZEN_SPEC.maxPerCluster) {
        decision = "REJECTED";
        rejectionReason = "max_per_cluster";
      } else if (usedClusterR + riskPct / EXP08_FROZEN_SPEC.baseRiskPerTradePct > EXP08_FROZEN_SPEC.clusterRiskBudgetR) {
        decision = "REJECTED";
        rejectionReason = "cluster_risk_budget_exhausted";
      }

      const inserted = await insertForwardSignalIdempotentDb({
        signalKey: signal.signalKey,
        researchExperimentId: EXP08_FORWARD_EXPERIMENT_ID,
        configurationHash: signal.configurationHash,
        datasetOrStreamIdentity: "binance_usdm_public_klines_1h",
        instrument: signal.symbol,
        timeframe: signal.timeframe,
        eventId: signal.eventKey,
        clusterId,
        regimeSnapshotId: signal.regimeSnapshotId,
        transitionId: signal.transitionId,
        evaluationTimestamp: new Date(signal.evaluationTimestamp),
        candleOpenTimestamp: new Date(signal.candleOpenTimestamp),
        candleCloseTimestamp: new Date(signal.candleCloseTimestamp),
        ingestionTimestamp: new Date(nowMs),
        processingTimestamp: new Date(),
        dataQualityState: auditState,
        decision,
        rejectionReason,
        hypotheticalInitialRiskPct: String(decision === "ACCEPTED" ? riskPct : 0),
        entryPrice: String(signal.entryPrice),
        stopLossPrice: String(signal.stopLossPrice),
        targetPrice: String(signal.targetPrice),
        costModel: EXP08_FROZEN_SPEC.costModel,
        outcomeStatus: decision === "ACCEPTED" ? "PENDING_OUTCOME" : "NOT_APPLICABLE",
        reconciliationStatus: decision === "ACCEPTED" ? "PENDING" : "NOT_APPLICABLE",
        metadata: { shockFeatures: signal.shockFeatures }
      });
      if (inserted) {
        signalsInserted += 1;
        if (decision === "ACCEPTED") openSignals.push(inserted);
      }
    }

    // 3. Resolve pending outcomes via authoritative outcome-v3 & reconcile
    const pending = await listPendingForwardSignalsDb(EXP08_FORWARD_EXPERIMENT_ID, 200);
    let outcomesResolved = 0;
    for (const p of pending) {
      const candles = candlesBySym.get(p.instrument) ?? [];
      const evalMs = new Date(p.evaluationTimestamp).getTime();
      const subsequent = candles.filter((c) => c.openTime > evalMs && c.complete);
      if (subsequent.length === 0) continue;

      const outcome = resolveForwardOutcomeV3({
        signal: {
          signalKey: p.signalKey,
          eventKey: p.eventId,
          symbol: p.instrument,
          timeframe: p.timeframe,
          direction: "LONG",
          configurationHash: p.configurationHash,
          evaluationTimestamp: evalMs,
          candleOpenTimestamp: new Date(p.candleOpenTimestamp).getTime(),
          candleCloseTimestamp: new Date(p.candleCloseTimestamp).getTime(),
          entryPrice: Number(p.entryPrice),
          stopLossPrice: Number(p.stopLossPrice),
          targetPrice: Number(p.targetPrice),
          entryAtrPct: 1.0,
          regimeSnapshotId: p.regimeSnapshotId,
          transitionId: p.transitionId,
          shockFeatures: p.metadata?.shockFeatures
        },
        subsequentCandles: subsequent
      });

      if (outcome.resolved || outcome.ambiguous) {
        const status = outcome.ambiguous ? "AMBIGUOUS" : outcome.status;
        await updateForwardSignalOutcomeDb({
          signalKey: p.signalKey,
          outcomeStatus: status,
          realizedNetR: outcome.netR !== null ? String(outcome.netR) : null,
          outcomeResolutionTimestamp: outcome.exitTimestamp ? new Date(outcome.exitTimestamp) : new Date(),
          reconciliationStatus: outcome.ambiguous ? "RECONCILIATION_REQUIRED" : "RECONCILED"
        });
        outcomesResolved += 1;
      }
    }

    await upsertForwardExperimentDb({
      ...exp,
      lastIngestionAt: new Date(nowMs),
      lastEvaluationAt: new Date(),
      ...(outcomesResolved > 0 ? { lastOutcomeAt: new Date(), lastReconciliationAt: new Date() } : { lastReconciliationAt: new Date() }),
      checkpoint: { lastProcessedCloseMs: nowMs }
    });
    console.log(`Forward cycle complete: ${signalsInserted} signals persisted, ${outcomesResolved} outcomes resolved.`);
  } finally {
    if (fs.existsSync(LOCK_FILE)) fs.unlinkSync(LOCK_FILE);
    await sql.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
