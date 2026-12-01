/**
 * Isolated Forward Shadow Cycle Runner (EXP-10-SWING-1D-DONCHIAN-SHADOW-V1).
 * Safety:
 * - Fail-closed unless EXP10_ENABLED === "true" AND DB experiment state === "RUNNING".
 * - Uses Binance USD-M public /fapi/v1/klines only (0 Twelve Data credits, 0 exchange credentials).
 * - Uses livePriceAtEval captured at evalTimeMs (no retrospective 00:00 UTC fill).
 * - Preserves EXP-08, EXP-09, strategy_configs, and TONUSDT disabled state.
 */
import fs from "node:fs";
import {
  EXP10_FORWARD_EXPERIMENT_ID,
  EXP10_FROZEN_CONFIG_HASH,
  EXP10_FROZEN_SPEC,
  EXP10_STRATEGY_REFERENCE,
  allocateExp10SignalsWithPortfolioCaps,
  assertExp10ConfigHash,
  evaluateExp10OnDailyClose,
  resolveExp10OutcomeDualCost,
  summarizeExp10ProspectiveAnalytics
} from "../packages/core/dist/index.js";
import {
  appendForwardAuditLogDb,
  getForwardExperimentDb,
  insertForwardDailySnapshotIdempotentDb,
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

const LOCK_FILE = "/tmp/exp10-swing-1d-donchian-shadow-v1.lock";
const DAY_MS = 86_400_000;

async function fetchPublicBinance1dAndLive(symbol, limit = 150) {
  const klineUrl = `https://fapi.binance.com/fapi/v1/klines?symbol=${symbol}&interval=1d&limit=${limit}`;
  const tickerUrl = `https://fapi.binance.com/fapi/v1/ticker/price?symbol=${symbol}`;
  const [kResp, tResp] = await Promise.all([
    fetch(klineUrl, { headers: { "User-Agent": "SignalEngineExp10Shadow/1.0" }, signal: AbortSignal.timeout(15_000) }),
    fetch(tickerUrl, { headers: { "User-Agent": "SignalEngineExp10Shadow/1.0" }, signal: AbortSignal.timeout(15_000) })
  ]);
  if (!kResp.ok) throw new Error(`Binance 1d klines HTTP ${kResp.status} for ${symbol}`);
  if (!tResp.ok) throw new Error(`Binance ticker/price HTTP ${tResp.status} for ${symbol}`);
  const [rows, ticker] = await Promise.all([kResp.json(), tResp.json()]);
  const now = Date.now();
  const candles = rows.map((r) => ({
    openTime: Number(r[0]),
    open: Number(r[1]),
    high: Number(r[2]),
    low: Number(r[3]),
    close: Number(r[4]),
    volume: Number(r[5]),
    closeTime: Number(r[6]),
    complete: Number(r[6]) <= now
  }));
  const latestBar = candles[candles.length - 1];
  const livePriceAtEval = Number(ticker.price);
  const livePriceTimestampMs = Number(ticker.time ?? now);
  const referenceNextBarOpen = latestBar && !latestBar.complete ? latestBar.open : null;
  return {
    candles,
    livePriceAtEval,
    livePriceTimestampMs,
    livePriceSource: "binance_usdm_ticker_price",
    referenceNextBarOpen
  };
}

export async function runExp10Cycle(deps = {}) {
  if ((deps.enabledEnv ?? process.env.EXP10_ENABLED) !== "true") {
    return { skipped: true, reason: "EXP10_ENABLED_NOT_TRUE" };
  }

  const getExp = deps.getForwardExperimentDb ?? getForwardExperimentDb;
  const exp = await getExp(EXP10_FORWARD_EXPERIMENT_ID);
  if (!exp) {
    return { skipped: true, reason: "EXP10_NOT_REGISTERED" };
  }
  if (exp.state !== "RUNNING") {
    return { skipped: true, reason: `EXP10_STATE_${exp.state}` };
  }

  try {
    assertExp10ConfigHash(exp.configurationHash);
  } catch (err) {
    await (deps.appendForwardAuditLogDb ?? appendForwardAuditLogDb)({
      researchExperimentId: EXP10_FORWARD_EXPERIMENT_ID,
      eventType: "CONFIG_HASH_MISMATCH",
      previousState: exp.state,
      newState: "FAILED",
      reason: err instanceof Error ? err.message : String(err)
    });
    throw err;
  }

  const nowMs = deps.nowMs ?? Date.now();
  const expStartedAtMs = exp.startedAt ? new Date(exp.startedAt).getTime() : nowMs;
  const fetcher = deps.fetchSymbolData ?? fetchPublicBinance1dAndLive;

  const symbolData = new Map();
  const missingSymbols = [];
  for (const sym of ACTIVE_SYMBOLS) {
    try {
      symbolData.set(sym, await fetcher(sym));
    } catch {
      missingSymbols.push(sym);
    }
  }

  const candidates = [];
  for (const sym of ACTIVE_SYMBOLS) {
    const data = symbolData.get(sym);
    if (!data) continue;
    const res = evaluateExp10OnDailyClose({
      symbol: sym,
      candles1d: data.candles,
      livePriceAtEval: data.livePriceAtEval,
      livePriceTimestampMs: data.livePriceTimestampMs ?? nowMs,
      livePriceSource: data.livePriceSource ?? "binance_usdm_ticker_price",
      referenceNextBarOpen: data.referenceNextBarOpen,
      configurationHash: exp.configurationHash,
      experimentStartedAtMs: expStartedAtMs,
      evalTimeMs: nowMs
    });
    if (res.dataQualityState !== "HEALTHY") {
      missingSymbols.push(sym);
    } else if (res.signal) {
      candidates.push(res.signal);
    }
  }
  const uniqueMissing = [...new Set(missingSymbols)];
  const healthySymbols = ACTIVE_SYMBOLS.length - uniqueMissing.length;

  const pendingRows = await (deps.listPendingForwardSignalsDb ?? listPendingForwardSignalsDb)(EXP10_FORWARD_EXPERIMENT_ID, 200);
  const openRefs = pendingRows
    .filter((r) => r.decision === "ACCEPTED")
    .map((r) => ({ symbol: r.instrument, direction: r.direction === "SHORT" ? "SHORT" : "LONG" }));

  const { accepted, rejected } = allocateExp10SignalsWithPortfolioCaps(candidates, openRefs);
  const insertSig = deps.insertForwardSignalIdempotentDb ?? insertForwardSignalIdempotentDb;

  let persistedAccepted = 0;
  let persistedRejected = 0;
  for (const sig of accepted) {
    const ins = await insertSig({
      signalKey: sig.signalKey,
      researchExperimentId: EXP10_FORWARD_EXPERIMENT_ID,
      configurationHash: sig.configurationHash,
      datasetOrStreamIdentity: "binance_usdm_public_1d",
      instrument: sig.symbol,
      timeframe: "1d",
      eventId: `donchian20_${sig.candleCloseTime}`,
      clusterId: `cluster_1d_${Math.floor(sig.entryTime / DAY_MS)}`,
      regimeSnapshotId: `ema20_50_adx14_${sig.candleCloseTime}`,
      evaluationTimestamp: new Date(sig.evaluationTime),
      candleOpenTimestamp: new Date(sig.candleOpenTime),
      candleCloseTimestamp: new Date(sig.candleCloseTime),
      ingestionTimestamp: new Date(nowMs),
      processingTimestamp: new Date(nowMs),
      dataQualityState: "HEALTHY",
      decision: "ACCEPTED",
      rejectionReason: null,
      riskAssessment: {
        stopDistancePct: sig.stopDistancePct,
        positionNotionalPct: sig.positionNotionalPct,
        riskPct: sig.riskPct
      },
      hypotheticalPositionSize: sig.positionNotionalPct.toFixed(6),
      hypotheticalInitialRiskPct: (sig.riskPct * 100).toFixed(4),
      entryPrice: sig.entryPrice.toFixed(8),
      stopLossPrice: sig.stopLossPrice.toFixed(8),
      targetPrice: sig.targetPrice.toFixed(8),
      costModel: "cost-v2-20bps+cost-v3-30bps+1bps8h",
      outcomeStatus: "PENDING_OUTCOME",
      reconciliationStatus: "PENDING",
      metadata: {
        direction: sig.direction,
        prospectiveExecutionModel: sig.prospectiveExecutionModel,
        livePriceTimestampMs: sig.livePriceTimestampMs,
        livePriceSource: sig.livePriceSource,
        referenceNextBarOpen: sig.referenceNextBarOpen,
        entrySlippageVsOpenBps: sig.entrySlippageVsOpenBps,
        donchianHigh: sig.donchianHigh,
        donchianLow: sig.donchianLow,
        atr14: sig.atr14,
        adx14: sig.adx14
      }
    });
    if (ins) persistedAccepted += 1;
  }

  for (const rej of rejected) {
    const sig = rej.signal;
    const ins = await insertSig({
      signalKey: `${sig.signalKey}_rej`,
      researchExperimentId: EXP10_FORWARD_EXPERIMENT_ID,
      configurationHash: sig.configurationHash,
      datasetOrStreamIdentity: "binance_usdm_public_1d",
      instrument: sig.symbol,
      timeframe: "1d",
      eventId: `donchian20_${sig.candleCloseTime}`,
      clusterId: `cluster_1d_${Math.floor(sig.entryTime / DAY_MS)}`,
      regimeSnapshotId: `ema20_50_adx14_${sig.candleCloseTime}`,
      evaluationTimestamp: new Date(sig.evaluationTime),
      candleOpenTimestamp: new Date(sig.candleOpenTime),
      candleCloseTimestamp: new Date(sig.candleCloseTime),
      ingestionTimestamp: new Date(nowMs),
      processingTimestamp: new Date(nowMs),
      dataQualityState: "HEALTHY",
      decision: "REJECTED",
      rejectionReason: rej.rejectionReason,
      riskAssessment: { stopDistancePct: sig.stopDistancePct },
      hypotheticalPositionSize: "0",
      hypotheticalInitialRiskPct: "0",
      entryPrice: sig.entryPrice.toFixed(8),
      stopLossPrice: sig.stopLossPrice.toFixed(8),
      targetPrice: sig.targetPrice.toFixed(8),
      costModel: "cost-v2-20bps+cost-v3-30bps+1bps8h",
      outcomeStatus: "REJECTED",
      reconciliationStatus: "NOT_APPLICABLE",
      metadata: {
        direction: sig.direction,
        prospectiveExecutionModel: sig.prospectiveExecutionModel
      }
    });
    if (ins) persistedRejected += 1;
  }

  // Resolve pending outcomes across closed 1d bars
  const updateOut = deps.updateForwardSignalOutcomeDb ?? updateForwardSignalOutcomeDb;
  let outcomesResolved = 0;
  for (const p of pendingRows) {
    if (p.decision !== "ACCEPTED") continue;
    const data = symbolData.get(p.instrument);
    if (!data) continue;
    const meta = p.metadata ?? {};
    const dir = meta.direction === "SHORT" ? "SHORT" : "LONG";
    const stopPct = Number(p.riskAssessment?.stopDistancePct ?? 0.03);
    const out = resolveExp10OutcomeDualCost({
      direction: dir,
      entryPrice: Number(p.entryPrice),
      stopLossPrice: Number(p.stopLossPrice),
      targetPrice: Number(p.targetPrice),
      stopDistancePct: stopPct,
      signalCandleOpenTime: new Date(p.candleOpenTimestamp).getTime(),
      subsequentClosedCandles1d: data.candles
    });
    if (out.resolved && out.netR20bps !== null) {
      await updateOut({
        signalKey: p.signalKey,
        outcomeStatus: `RESOLVED_${out.exitReason}`,
        realizedNetR: out.netR20bps.toFixed(4),
        outcomeResolutionTimestamp: new Date(out.exitTime ?? nowMs),
        reconciliationStatus: "RECONCILED",
        metadata: {
          ...meta,
          exitReason: out.exitReason,
          exitPrice: out.exitPrice,
          holdBars: out.holdBars,
          grossR: out.grossR,
          fundingBps: out.fundingBps,
          costR20bps: out.costR20bps,
          netR20bps: out.netR20bps,
          costR30bps: out.costR30bps,
          netR30bps: out.netR30bps
        }
      });
      outcomesResolved += 1;
    }
  }

  const allSignals = await (deps.listForwardSignalsDb ?? listForwardSignalsDb)(EXP10_FORWARD_EXPERIMENT_ID, 1000);
  const analytics = summarizeExp10ProspectiveAnalytics(
    allSignals.map((s) => {
      const m = s.metadata ?? {};
      return {
        symbol: s.instrument,
        decision: s.decision,
        outcomeStatus: s.outcomeStatus,
        grossR: typeof m.grossR === "number" ? m.grossR : null,
        netR20bps: s.realizedNetR !== null ? Number(s.realizedNetR) : null,
        netR30bps: typeof m.netR30bps === "number" ? m.netR30bps : null,
        evaluationTimestampMs: new Date(s.evaluationTimestamp).getTime()
      };
    })
  );

  const snapshotDateUtc = new Date(nowMs).toISOString().slice(0, 10);
  const eq20 = 1.0 + analytics.completedTrades * analytics.netExpectancy20bpsR * 0.01;
  const eq30 = 1.0 + analytics.completedTrades * analytics.netExpectancy30bpsR * 0.01;

  await (deps.insertForwardDailySnapshotIdempotentDb ?? insertForwardDailySnapshotIdempotentDb)({
    researchExperimentId: EXP10_FORWARD_EXPERIMENT_ID,
    snapshotDateUtc,
    configurationHash: exp.configurationHash,
    openPositions: analytics.openPositions,
    closedTrades: analytics.completedTrades,
    equity20bps: eq20.toFixed(6),
    equity30bps: eq30.toFixed(6),
    drawdown20bpsPct: analytics.maxDrawdown20bpsPct.toFixed(4),
    drawdown30bpsPct: analytics.maxDrawdown30bpsPct.toFixed(4),
    healthySymbols,
    missingSymbols: uniqueMissing,
    metadata: {
      topSymbol: analytics.concentration.topSymbol,
      trxUsdtShareOfPositiveRPct: analytics.concentration.trxUsdtShareOfPositiveRPct
    }
  });

  await (deps.upsertForwardExperimentDb ?? upsertForwardExperimentDb)({
    experimentId: EXP10_FORWARD_EXPERIMENT_ID,
    experimentVersion: "1.0.0",
    strategyReference: EXP10_STRATEGY_REFERENCE,
    configurationHash: EXP10_FROZEN_CONFIG_HASH,
    state: exp.state,
    lastEvaluationAt: new Date(nowMs),
    ...(outcomesResolved > 0 ? { lastOutcomeAt: new Date(nowMs) } : {}),
    config: EXP10_FROZEN_SPEC,
    checkpoint: {
      ...(exp.checkpoint ?? {}),
      lastSnapshotDateUtc: snapshotDateUtc,
      healthySymbols,
      missingSymbols: uniqueMissing
    }
  });

  return {
    skipped: false,
    healthySymbols,
    persistedAccepted,
    persistedRejected,
    outcomesResolved,
    snapshotDateUtc
  };
}

const isCli = process.argv[1]?.endsWith("run_exp10_forward_shadow_cycle.mjs");
if (isCli) {
  if (fs.existsSync(LOCK_FILE)) {
    const existingPid = Number(fs.readFileSync(LOCK_FILE, "utf8").trim());
    let alive = false;
    if (Number.isInteger(existingPid) && existingPid > 0) {
      try {
        process.kill(existingPid, 0);
        alive = true;
      } catch {
        alive = false;
      }
    }
    if (alive) {
      console.log("Lock file present for active PID; skipping concurrent EXP-10 invocation.");
      await sql.end();
      process.exit(0);
    }
    fs.unlinkSync(LOCK_FILE);
  }
  fs.writeFileSync(LOCK_FILE, String(process.pid));
  try {
    const summary = await runExp10Cycle();
    console.log(JSON.stringify(summary));
  } finally {
    if (fs.existsSync(LOCK_FILE)) fs.unlinkSync(LOCK_FILE);
    await sql.end();
  }
}
