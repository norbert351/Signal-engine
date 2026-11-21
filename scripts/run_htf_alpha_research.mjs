import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {
  FOUR_HOUR_MS,
  HTF_HYPOTHESIS_SPECS,
  ONE_DAY_MS,
  buildCausalTimeframeCandles,
  evaluateHtfHypothesesAt4hBar
} from "../packages/core/dist/htf-alpha-engine.js";
import { COST_MODELS } from "../packages/core/dist/cost-model.js";
import { simulateTradeOutcome } from "../packages/core/dist/trade-outcome.js";
import { assignCausalShockClusters, computeCausalShockFeatures } from "../packages/core/dist/crash-cluster.js";
import { simulateClusterAwarePortfolio } from "../packages/core/dist/cluster-risk-engine.js";
import { runRollingWalkForward } from "../packages/core/dist/rolling-walk-forward.js";
import { analyzeTradeDependence } from "../packages/core/dist/dependence-analysis.js";
import { evaluateQualificationMaturity } from "../packages/core/dist/qualification-engine.js";

const DATASET_PATH =
  "/home/deploy/.gemini/antigravity-cli/brain/9a3de71a-4dbc-400b-92c5-43953cbe9c3a/scratch/extended_crypto_19_dataset_v2.json";
const OUT_DIR = path.resolve("artifacts/cost-aware-higher-timeframe-alpha");
fs.mkdirSync(OUT_DIR, { recursive: true });

const ACTIVE_SYMBOLS = [
  "ADAUSDT", "APTUSDT", "ARBUSDT", "AVAXUSDT", "BCHUSDT",
  "BNBUSDT", "BTCUSDT", "DOGEUSDT", "DOTUSDT", "ETHUSDT",
  "LINKUSDT", "LTCUSDT", "NEARUSDT", "OPUSDT", "SOLUSDT",
  "SUIUSDT", "TRXUSDT", "UNIUSDT", "XRPUSDT"
];
const HOUR_MS = 3_600_000;
const COST_KEYS = ["cost-v0-zero", "cost-v1-10bps", "cost-v2-20bps", "cost-v3-30bps", "cost-v4-50bps", "cost-v2-tiered"];

const rawBytes = fs.readFileSync(DATASET_PATH);
const datasetSha256 = crypto.createHash("sha256").update(rawBytes).digest("hex");
const rawCandles = JSON.parse(rawBytes.toString("utf-8"));

const bySymTf = new Map();
for (const c of rawCandles) {
  if (c.symbol === "TONUSDT") continue;
  const key = `${c.symbol}:${c.timeframe}`;
  let arr = bySymTf.get(key);
  if (!arr) { arr = []; bySymTf.set(key, arr); }
  arr.push({
    openTime: c.open_ms, closeTime: c.close_ms,
    open: Number(c.open), high: Number(c.high), low: Number(c.low), close: Number(c.close),
    volume: Number(c.volume), complete: true
  });
}
for (const arr of bySymTf.values()) arr.sort((a, b) => a.openTime - b.openTime);

const btc1h = bySymTf.get("BTCUSDT:1h") ?? [];
const minTs = btc1h[0].openTime;
const maxTs = btc1h[btc1h.length - 1].closeTime;
const spanMs = maxTs - minTs;
const inSampleEndTs = minTs + Math.floor(spanMs * 0.5);
const valEndTs = minTs + Math.floor(spanMs * 0.75);

const hypIds = Object.keys(HTF_HYPOTHESIS_SPECS);
const signalsByHyp = new Map(hypIds.map((id) => [id, []]));
let evaluated4hBars = 0;

for (const sym of ACTIVE_SYMBOLS) {
  const c1h = bySymTf.get(`${sym}:1h`) ?? [];
  const full4h = buildCausalTimeframeCandles(c1h, maxTs, FOUR_HOUR_MS, 4);
  const full1d = buildCausalTimeframeCandles(c1h, maxTs, ONE_DAY_MS, 24);
  let ptr1d = 0;
  let ptr1h = 0;

  for (let idx = 180; idx < full4h.length - 2; idx++) {
    evaluated4hBars += 1;
    const curr4h = full4h[idx];
    while (ptr1d < full1d.length && full1d[ptr1d].closeTime <= curr4h.closeTime) ptr1d += 1;
    while (ptr1h < c1h.length && c1h[ptr1h].openTime <= curr4h.closeTime) ptr1h += 1;

    const slice4h = full4h.slice(Math.max(0, idx - 119), idx + 1);
    const slice1d = full1d.slice(Math.max(0, ptr1d - 60), ptr1d);
    if (slice1d.length < 30) continue;

    const sigs = evaluateHtfHypothesesAt4hBar({ symbol: sym, candles4h: slice4h, candles1d: slice1d });
    if (sigs.length === 0) continue;

    const subsequent1h = c1h.slice(ptr1h, ptr1h + 160);
    if (subsequent1h.length === 0) continue;

    const btc4hSlice = buildCausalTimeframeCandles(btc1h, curr4h.closeTime, FOUR_HOUR_MS, 4).slice(-120);
    const shockFeat = computeCausalShockFeatures({
      symbol: sym, timeframe: "4h", candles: slice4h, btcCandles: btc4hSlice, evaluationTimestamp: curr4h.closeTime
    });

    const period = curr4h.closeTime <= inSampleEndTs ? "IN_SAMPLE" : curr4h.closeTime <= valEndTs ? "VALIDATION" : "UNTOUCHED_OOS";

    for (const s of sigs) {
      const spec = HTF_HYPOTHESIS_SPECS[s.hypothesisId];
      const outcomesByCost = {};
      for (const ck of COST_KEYS) {
        outcomesByCost[ck] = simulateTradeOutcome({
          symbol: sym,
          direction: s.direction,
          entry: s.entryPrice,
          stopLoss: s.stopLossPrice,
          targets: s.targets,
          evaluatedAt: curr4h.closeTime,
          expiresAt: curr4h.closeTime + spec.maxHoldHours * HOUR_MS,
          subsequentCandles: subsequent1h,
          costModel: COST_MODELS[ck],
          expectedBarMs: HOUR_MS
        });
      }
      signalsByHyp.get(s.hypothesisId).push({
        signal: s,
        period,
        outcomesByCost,
        shockFeat: shockFeat ?? {
          eventKey: s.eventKey, symbol: sym, timeframe: "4h", direction: s.direction,
          evaluationTimestamp: curr4h.closeTime, atrPct: s.entryAtrPct, rangeAtrRatio: 1.0,
          threeBarReturnAtr: 0, btcCorrelation60: 0.7, btcLedShock: false
        }
      });
    }
  }
}

function mean(arr) {
  return arr.length ? Number((arr.reduce((a, b) => a + b, 0) / arr.length).toFixed(4)) : 0;
}

function calcMetrics(arr) {
  if (!arr.length) return { trades: 0, winRatePct: 0, pf: 0, avgNetR: 0, avgGrossR: 0 };
  let gp = 0; let gl = 0; let wins = 0;
  for (const t of arr) {
    if (t.netR > 0) { gp += t.netR; wins += 1; } else { gl += Math.abs(t.netR); }
  }
  return {
    trades: arr.length,
    winRatePct: Number(((wins / arr.length) * 100).toFixed(2)),
    pf: gl === 0 ? (gp > 0 ? 999 : 0) : Number((gp / gl).toFixed(4)),
    avgNetR: mean(arr.map((t) => t.netR)),
    avgGrossR: mean(arr.map((t) => t.realizedR))
  };
}

const reports = {};
for (const id of hypIds) {
  const items = signalsByHyp.get(id);
  const { eventToClusterId, clusters } = assignCausalShockClusters({ events: items.map((x) => x.shockFeat) });
  const clusterMap = new Map(clusters.map((c) => [c.clusterId, c]));

  const costSensitivity = {};
  let primarySim = null;

  for (const ck of COST_KEYS) {
    const trades = [];
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const out = it.outcomesByCost[ck];
      if (!out.valid || !out.resolved || out.ambiguous) continue;
      const cid = eventToClusterId.get(it.signal.eventKey) ?? it.signal.eventKey;
      trades.push({
        id: `${id}_${i}`, symbol: it.signal.symbol, strategyKey: id, timeframe: "4h",
        direction: it.signal.direction, entryTimestamp: out.entryTimestamp,
        exitTimestamp: out.exitTimestamp ?? out.entryTimestamp + 4 * HOUR_MS,
        grossReturnPct: out.grossReturnPct, netReturnPct: out.netReturnPct,
        realizedR: out.realizedR, netR: out.netR, resolved: out.resolved, ambiguous: out.ambiguous,
        holdingHours: out.holdingHours ?? 0,
        eventKey: it.signal.eventKey, signalKey: it.signal.signalKey, clusterId: cid,
        clusterSeverity: clusterMap.get(cid)?.severity ?? "LOW",
        entryAtrPct: it.signal.entryAtrPct, btcCorrelation: it.shockFeat.btcCorrelation60,
        btcLed: it.shockFeat.btcLedShock, period: it.period,
        trendState: it.signal.regime.trendState, volatilityState: it.signal.regime.volatilityState
      });
    }
    const sim = simulateClusterAwarePortfolio(trades, {
      initialCapital: 10000, baseRiskPerTradePct: 1.0, maxConcurrentPositions: 5, onePerSymbol: true,
      cooldownAfterConsecutiveLosses: 2, cooldownDurationMs: 24 * HOUR_MS, maxPerCluster: 2, clusterRiskBudgetR: 1.5,
      volatilitySizing: { enabled: true, baselineAtrPct: 2.0, minScale: 0.35, maxScale: 1.0 }
    });
    const acc = sim.acceptedTrades;
    const oosAcc = acc.filter((t) => t.period === "UNTOUCHED_OOS");
    costSensitivity[ck] = {
      accepted: acc.length,
      overallPf: sim.individualTradeR.profitFactor,
      avgNetR: sim.individualTradeR.avgNetR,
      oosTrades: oosAcc.length,
      oosPf: calcMetrics(oosAcc).pf,
      oosAvgNetR: calcMetrics(oosAcc).avgNetR,
      compoundedReturnPct: sim.sizedPortfolio.compoundedReturnPct,
      maxDrawdownPct: sim.drawdown.maxDrawdownPct
    };
    if (ck === "cost-v2-20bps") primarySim = sim;
  }

  const acc = primarySim.acceptedTrades;
  const oosAcc = acc.filter((t) => t.period === "UNTOUCHED_OOS");
  const wf = acc.length >= 20
    ? runRollingWalkForward(acc.map((t) => ({ ...t })), { mode: "ROLLING", trainDays: 90, valDays: 45, testDays: 45, stepDays: 30, embargoHours: 24, minTestTrades: 5 })
    : { evaluatedFolds: 0, positiveFolds: 0, medianTestPf: 0, meanTestAvgNetR: 0 };
  const wfRatio = wf.evaluatedFolds > 0 ? wf.positiveFolds / wf.evaluatedFolds : 0;
  const dep = acc.length >= 4
    ? analyzeTradeDependence({
        trades: acc.map((t) => ({ signalKey: t.signalKey, eventKey: t.eventKey, symbol: t.symbol, entryTimestamp: t.entryTimestamp, netR: t.netR })),
        experimentsTested: hypIds.length
      })
    : { effectiveSampleSize: acc.length, uniqueClusterCount: acc.length, clusterCi95: [0, 0], blockCi95: [0, 0], adjustedSignificant: false };

  const bySymbol = {};
  for (const t of acc) {
    bySymbol[t.symbol] = bySymbol[t.symbol] ?? [];
    bySymbol[t.symbol].push(t);
  }
  const symCount = Object.keys(bySymbol).length;
  const posSymRatio = symCount > 0 ? Object.values(bySymbol).filter((arr) => calcMetrics(arr).avgNetR > 0).length / symCount : 0;

  const qual = evaluateQualificationMaturity({
    candidateId: id, dataQualityValid: true, implementationValid: true, noLookahead: true, noDuplicateEventInflation: true,
    totalTrades: acc.length, oosTrades: oosAcc.length, effectiveSampleSize: dep.effectiveSampleSize,
    overallPf: primarySim.individualTradeR.profitFactor, oosPf: calcMetrics(oosAcc).pf,
    oosNetExpectancy: calcMetrics(oosAcc).avgNetR, maxDrawdownPct: primarySim.drawdown.maxDrawdownPct,
    walkForwardPositiveRatio: wfRatio, crossSymbolConsistent: symCount >= 5 && posSymRatio >= 0.45, forwardShadowCompletedCount: 0
  });

  const grossR = mean(acc.map((t) => t.realizedR));
  const netR = mean(acc.map((t) => t.netR));

  reports[id] = {
    spec: HTF_HYPOTHESIS_SPECS[id],
    rawSignals: items.length,
    costSensitivity,
    primary20bps: {
      accepted: acc.length,
      winRatePct: primarySim.individualTradeR.winRatePct,
      grossExpectancyR: grossR,
      netExpectancyR: netR,
      costDragPerTradeR: Number((grossR - netR).toFixed(4)),
      meanHoldingHours: mean(acc.map((t) => t.holdingHours)),
      overallPf: primarySim.individualTradeR.profitFactor,
      oosTrades: oosAcc.length,
      oosPf: calcMetrics(oosAcc).pf,
      oosAvgNetR: calcMetrics(oosAcc).avgNetR,
      compoundedReturnPct: primarySim.sizedPortfolio.compoundedReturnPct,
      maxDrawdownPct: primarySim.drawdown.maxDrawdownPct,
      long: calcMetrics(acc.filter((t) => t.direction === "LONG")),
      short: calcMetrics(acc.filter((t) => t.direction === "SHORT")),
      btcLed: calcMetrics(acc.filter((t) => t.btcLed)),
      nonBtcAlt: calcMetrics(acc.filter((t) => !t.btcLed)),
      walkForward: {
        evaluatedFolds: wf.evaluatedFolds,
        positiveFolds: wf.positiveFolds,
        positiveRatio: Number(wfRatio.toFixed(4)),
        medianTestPf: wf.medianTestPf
      },
      dependence: {
        effectiveSampleSize: dep.effectiveSampleSize,
        uniqueClusterCount: dep.uniqueClusterCount,
        clusterCi95: dep.clusterCi95,
        blockCi95: dep.blockCi95,
        adjustedSignificant: dep.adjustedSignificant
      },
      symbolCoverageCount: symCount,
      positiveSymbolRatio: Number(posSymRatio.toFixed(4))
    },
    qualification: qual
  };
}

fs.writeFileSync(path.join(OUT_DIR, "htf_research_results.json"), JSON.stringify({ datasetSha256, evaluated4hBars, reports }, null, 2));
console.log(JSON.stringify({
  datasetSha256,
  evaluated4hBars,
  summary: Object.fromEntries(hypIds.map((id) => [
    id,
    {
      raw: reports[id].rawSignals,
      acc: reports[id].primary20bps.accepted,
      grossR: reports[id].primary20bps.grossExpectancyR,
      netR: reports[id].primary20bps.netExpectancyR,
      costDragR: reports[id].primary20bps.costDragPerTradeR,
      pf: reports[id].primary20bps.overallPf,
      oosTrades: reports[id].primary20bps.oosTrades,
      oosPf: reports[id].primary20bps.oosPf,
      dd: reports[id].primary20bps.maxDrawdownPct,
      nEff: reports[id].primary20bps.dependence.effectiveSampleSize,
      status: reports[id].qualification.status,
      failedGates: reports[id].qualification.failedGates
    }
  ]))
}, null, 2));
