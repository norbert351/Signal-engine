/**
 * Isolated Forward Shadow Cycle Runner (EXP-09-HTF-A2-BFG-SHADOW-V1).
 * Safety:
 * - Exits cleanly unless DB experiment state === "RUNNING".
 * - Uses Binance USD-M public /fapi/v1/klines only (0 Twelve Data credits, 0 exchange credentials).
 * - Preserves EXP-08-FORWARD-SHADOW-V1, strategy_configs, and TONUSDT disabled state.
 */
import fs from "node:fs";
import {
  EXP09_FORWARD_EXPERIMENT_ID,
  EXP09_FROZEN_CONFIG_HASH,
  EXP09_FROZEN_SPEC,
  EXP09_STRATEGY_REFERENCE,
  clusterForwardSignals,
  evaluateFrozenExp09OnLatestBar,
  resolveExp09OutcomeV3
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

const LOCK_FILE = "/tmp/exp09-htf-a2-bfg-shadow-v1.lock";
const HOUR_MS = 3_600_000;

async function fetchPublicBinance1h(symbol, limit = 1500) {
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
    const exp = await getForwardExperimentDb(EXP09_FORWARD_EXPERIMENT_ID);
    if (!exp) {
      console.log(`Experiment ${EXP09_FORWARD_EXPERIMENT_ID} not initialized. Exiting.`);
      return;
    }

    if (exp.state !== "RUNNING") {
      console.log(`Experiment ${exp.experimentId} state=${exp.state} (not RUNNING). No forward observations collected.`);
      return;
    }

    if (exp.configurationHash !== EXP09_FROZEN_CONFIG_HASH) {
      await appendForwardAuditLogDb({
        researchExperimentId: EXP09_FORWARD_EXPERIMENT_ID,
        eventType: "CONFIG_HASH_MISMATCH",
        previousState: exp.state,
        newState: "DEGRADED",
        reason: `Expected ${EXP09_FROZEN_CONFIG_HASH}, got ${exp.configurationHash}`
      });
      throw new Error("EXP-09 configuration hash mismatch");
    }

    const nowMs = Date.now();
    const expStartedAtMs = exp.startedAt ? new Date(exp.startedAt).getTime() : nowMs;
    const btcCandles1h = await fetchPublicBinance1h("BTCUSDT", 1500);
    const candlesBySym = new Map([["BTCUSDT", btcCandles1h]]);
    for (const sym of ACTIVE_SYMBOLS) {
      if (sym !== "BTCUSDT") {
        candlesBySym.set(sym, await fetchPublicBinance1h(sym, 1500));
      }
    }

    // 1. Evaluate canonical EXP-09 on latest finalized 4h bar per symbol (prospective-only)
    const generated = [];
    let instrumentsHealthy = 0;
    for (const sym of ACTIVE_SYMBOLS) {
      const candles1h = candlesBySym.get(sym) ?? [];
      const { audit, signal, skipReason } = evaluateFrozenExp09OnLatestBar({
        symbol: sym,
        candles1h,
        btcCandles1h,
        configurationHash: exp.configurationHash,
        experimentStartedAtMs: expStartedAtMs,
        nowMs
      });
      if (audit.state === "HEALTHY") instrumentsHealthy += 1;
      if (signal) generated.push({ signal, auditState: audit.state });
      else if (skipReason && skipReason !== "NO_ELIGIBLE_FORWARD_BAR" && skipReason !== "NO_SETUP") {
        console.log(`[${sym}] skipped: ${skipReason} (${audit.state})`);
      }
    }

    // 2. Causal cluster assignment & R6 cluster-risk gating
    const existingSignals = await listForwardSignalsDb(EXP09_FORWARD_EXPERIMENT_ID, 500);
    const openSignals = existingSignals.filter((s) => s.decision === "ACCEPTED" && s.outcomeStatus === "PENDING_OUTCOME");

    // 1-loss 48h cooldown by symbol
    const cooldownUntilBySym = new Map();
    const resolvedClosed = existingSignals
      .filter((s) => s.decision === "ACCEPTED" && s.outcomeResolutionTimestamp && Number(s.realizedNetR ?? 0) <= 0)
      .sort((a, b) => new Date(a.outcomeResolutionTimestamp).getTime() - new Date(b.outcomeResolutionTimestamp).getTime());
    for (const s of resolvedClosed) {
      cooldownUntilBySym.set(
        s.instrument,
        new Date(s.outcomeResolutionTimestamp).getTime() + EXP09_FROZEN_SPEC.cooldownDurationHours * HOUR_MS
      );
    }

    const { eventToClusterId } = clusterForwardSignals(generated.map((g) => g.signal));

    let signalsInserted = 0;
    for (const { signal, auditState } of generated) {
      const clusterId = eventToClusterId.get(signal.eventKey) ?? signal.eventKey;
      const openInSym = openSignals.some((o) => o.instrument === signal.symbol);
      const openInCluster = openSignals.filter((o) => o.clusterId === clusterId);
      const usedClusterR = openInCluster.reduce(
        (s, o) => s + Number(o.hypotheticalInitialRiskPct) / EXP09_FROZEN_SPEC.baseRiskPerTradePct,
        0
      );

      const volScale = Math.max(
        EXP09_FROZEN_SPEC.minVolScale,
        Math.min(EXP09_FROZEN_SPEC.maxVolScale, EXP09_FROZEN_SPEC.baselineAtrPct / Math.max(0.01, signal.entryAtrPct))
      );
      let riskPct = EXP09_FROZEN_SPEC.baseRiskPerTradePct * volScale;
      const corr = signal.shockFeatures.btcCorrelation60 ?? 0.7;
      if (corr >= EXP09_FROZEN_SPEC.minCorrThreshold && openSignals.length > 0) {
        riskPct = riskPct / Math.sqrt(1 + corr * openSignals.length);
      }
      riskPct = Number(riskPct.toFixed(4));

      let decision = "ACCEPTED";
      let rejectionReason = null;
      const symCd = cooldownUntilBySym.get(signal.symbol);
      if (symCd !== undefined && signal.evaluationTimestamp < symCd) {
        decision = "REJECTED";
        rejectionReason = "symbol_loss_cooldown";
      } else if (openSignals.length >= EXP09_FROZEN_SPEC.maxConcurrentPositions) {
        decision = "REJECTED";
        rejectionReason = "max_concurrent_positions";
      } else if (openInSym) {
        decision = "REJECTED";
        rejectionReason = "one_per_symbol";
      } else if (openInCluster.length >= EXP09_FROZEN_SPEC.maxPerCluster) {
        decision = "REJECTED";
        rejectionReason = "max_per_cluster";
      } else if (usedClusterR + riskPct / EXP09_FROZEN_SPEC.baseRiskPerTradePct > EXP09_FROZEN_SPEC.clusterRiskBudgetR) {
        decision = "REJECTED";
        rejectionReason = "cluster_risk_budget_exhausted";
      }

      const inserted = await insertForwardSignalIdempotentDb({
        signalKey: signal.signalKey,
        researchExperimentId: EXP09_FORWARD_EXPERIMENT_ID,
        configurationHash: signal.configurationHash,
        datasetOrStreamIdentity: "binance_usdm_public_klines_1h_to_4h",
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
        costModel: EXP09_FROZEN_SPEC.costModel,
        outcomeStatus: decision === "ACCEPTED" ? "PENDING_OUTCOME" : "NOT_APPLICABLE",
        reconciliationStatus: decision === "ACCEPTED" ? "PENDING" : "NOT_APPLICABLE",
        metadata: {
          strategyReference: EXP09_STRATEGY_REFERENCE,
          shockFeatures: signal.shockFeatures
        }
      });
      if (inserted) {
        signalsInserted += 1;
        if (decision === "ACCEPTED") openSignals.push(inserted);
      }
    }

    // 3. Resolve pending outcomes via authoritative outcome-v3 & reconcile
    const pending = await listPendingForwardSignalsDb(EXP09_FORWARD_EXPERIMENT_ID, 200);
    let outcomesResolved = 0;
    for (const p of pending) {
      const candles1h = candlesBySym.get(p.instrument) ?? [];
      const evalMs = new Date(p.evaluationTimestamp).getTime();
      const subsequent = candles1h.filter((c) => c.openTime > evalMs && c.complete);
      if (subsequent.length === 0) continue;

      const outcome = resolveExp09OutcomeV3({
        signal: {
          signalKey: p.signalKey,
          eventKey: p.eventId,
          symbol: p.instrument,
          timeframe: p.timeframe,
          direction: "SHORT",
          configurationHash: p.configurationHash,
          evaluationTimestamp: evalMs,
          candleOpenTimestamp: new Date(p.candleOpenTimestamp).getTime(),
          candleCloseTimestamp: new Date(p.candleCloseTimestamp).getTime(),
          entryPrice: Number(p.entryPrice),
          stopLossPrice: Number(p.stopLossPrice),
          targetPrice: Number(p.targetPrice),
          entryAtrPct: 2.0,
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
    console.log(
      `EXP-09 forward cycle complete: ${instrumentsHealthy}/${ACTIVE_SYMBOLS.length} healthy instruments, ${signalsInserted} signals persisted, ${outcomesResolved} outcomes resolved.`
    );
  } finally {
    if (fs.existsSync(LOCK_FILE)) fs.unlinkSync(LOCK_FILE);
    await sql.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
