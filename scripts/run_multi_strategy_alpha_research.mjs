import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {
  ALPHA_STRATEGY_SPECS,
  buildCausal4hCandles,
  evaluateMultiStrategyAlphaAtBar
} from "../packages/core/dist/multi-strategy-alpha.js";
import { COST_MODELS } from "../packages/core/dist/cost-model.js";
import { simulateTradeOutcome } from "../packages/core/dist/trade-outcome.js";
import { assignCausalShockClusters, computeCausalShockFeatures } from "../packages/core/dist/crash-cluster.js";
import { simulateClusterAwarePortfolio } from "../packages/core/dist/cluster-risk-engine.js";
import { runRollingWalkForward } from "../packages/core/dist/rolling-walk-forward.js";
import { analyzeTradeDependence } from "../packages/core/dist/dependence-analysis.js";
import { evaluateQualificationMaturity } from "../packages/core/dist/qualification-engine.js";

const DATASET_PATH =
  "/home/deploy/.gemini/antigravity-cli/brain/9a3de71a-4dbc-400b-92c5-43953cbe9c3a/scratch/extended_crypto_19_dataset_v2.json";
const OUT_DIR = path.resolve("artifacts/multi-strategy-alpha");
fs.mkdirSync(OUT_DIR, { recursive: true });

const ACTIVE_SYMBOLS = [
  "ADAUSDT", "APTUSDT", "ARBUSDT", "AVAXUSDT", "BCHUSDT",
  "BNBUSDT", "BTCUSDT", "DOGEUSDT", "DOTUSDT", "ETHUSDT",
  "LINKUSDT", "LTCUSDT", "NEARUSDT", "OPUSDT", "SOLUSDT",
  "SUIUSDT", "TRXUSDT", "UNIUSDT", "XRPUSDT"
];
const HOUR_MS = 3_600_000;
const COST_KEYS = ["cost-v1-10bps", "cost-v2-20bps", "cost-v3-30bps", "cost-v4-50bps", "cost-v2-tiered"];

const rawBytes = fs.readFileSync(DATASET_PATH);
const datasetSha256 = crypto.createHash("sha256").update(rawBytes).digest("hex");
const rawCandles = JSON.parse(rawBytes.toString("utf-8"));

const bySymTf = new Map();
for (const c of rawCandles) {
  if (c.symbol === "TONUSDT") continue;
  const key = `${c.symbol}:${c.timeframe}`;
  let arr = bySymTf.get(key);
  if (!arr) {
    arr = [];
    bySymTf.set(key, arr);
  }
  arr.push({
    openTime: c.open_ms,
    closeTime: c.close_ms,
    open: Number(c.open),
    high: Number(c.high),
    low: Number(c.low),
    close: Number(c.close),
    volume: Number(c.volume),
    complete: true
  });
}
for (const arr of bySymTf.values()) arr.sort((a, b) => a.openTime - b.openTime);

const btc1h = bySymTf.get("BTCUSDT:1h") ?? [];
const minTs = btc1h[0].openTime;
const maxTs = btc1h[btc1h.length - 1].closeTime;
const spanMs = maxTs - minTs;
const inSampleEndTs = minTs + Math.floor(spanMs * 0.5);
const valEndTs = minTs + Math.floor(spanMs * 0.75);

const strategyIds = Object.keys(ALPHA_STRATEGY_SPECS);
const signalsByStrategy = new Map(strategyIds.map((id) => [id, []]));
const evalCounts = { evaluatedBars: 0, rawSignalsByStrategy: Object.fromEntries(strategyIds.map((id) => [id, 0])) };

for (const sym of ACTIVE_SYMBOLS) {
  const c1h = bySymTf.get(`${sym}:1h`) ?? [];
  const c15m = bySymTf.get(`${sym}:15m`) ?? [];
  const full4h = buildCausal4hCandles(c1h, maxTs);
  let ptr4h = 0;

  for (let idx = 215; idx < c1h.length - 2; idx++) {
    evalCounts.evaluatedBars += 1;
    const curr = c1h[idx];
    while (ptr4h < full4h.length && full4h[ptr4h].closeTime <= curr.closeTime) ptr4h += 1;
    const slice4h = full4h.slice(Math.max(0, ptr4h - 80), ptr4h);
    const slice1h = c1h.slice(Math.max(0, idx - 149), idx + 1);

    const results = evaluateMultiStrategyAlphaAtBar({
      symbol: sym,
      candles1h: slice1h,
      candles4h: slice4h
    });

    for (const r of results) {
      if (!r.signal) continue;
      evalCounts.rawSignalsByStrategy[r.strategyId] += 1;
      const spec = ALPHA_STRATEGY_SPECS[r.strategyId];
      const subsequent = c1h.slice(idx + 1, idx + spec.maxHoldBars + 12);
      const subLtf = c15m.filter((b) => b.openTime > curr.closeTime && b.openTime <= curr.closeTime + spec.maxHoldBars * HOUR_MS);
      if (subsequent.length === 0) continue;

      const outcomesByCost = {};
      for (const ck of COST_KEYS) {
        outcomesByCost[ck] = simulateTradeOutcome({
          symbol: sym,
          direction: r.signal.direction,
          entry: r.signal.entryPrice,
          stopLoss: r.signal.stopLossPrice,
          targets: r.signal.targets,
          evaluatedAt: curr.closeTime,
          expiresAt: curr.closeTime + spec.maxHoldBars * HOUR_MS,
          subsequentCandles: subsequent,
          lowerTimeframeCandles: subLtf,
          costModel: COST_MODELS[ck],
          expectedBarMs: HOUR_MS
        });
      }

      const shockFeat = computeCausalShockFeatures({
        symbol: sym,
        timeframe: "1h",
        candles: slice1h,
        btcCandles: btc1h.filter((b) => b.closeTime <= curr.closeTime).slice(-120),
        evaluationTimestamp: curr.closeTime
      });

      const period = curr.closeTime <= inSampleEndTs ? "IN_SAMPLE" : curr.closeTime <= valEndTs ? "VALIDATION" : "UNTOUCHED_OOS";
      signalsByStrategy.get(r.strategyId).push({
        signal: r.signal,
        period,
        outcomesByCost,
        shockFeat: shockFeat ?? {
          eventKey: r.signal.eventKey,
          symbol: sym,
          timeframe: "1h",
          direction: r.signal.direction,
          evaluationTimestamp: curr.closeTime,
          atrPct: r.signal.entryAtrPct,
          rangeAtrRatio: 1.0,
          threeBarReturnAtr: 0,
          btcCorrelation60: 0.7,
          btcLedShock: false
        }
      });
    }
  }
}

function calcMetrics(arr) {
  if (!arr.length) return { trades: 0, winRatePct: 0, profitFactor: 0, avgNetR: 0, totalNetR: 0 };
  let gp = 0;
  let gl = 0;
  let wins = 0;
  let sumR = 0;
  for (const t of arr) {
    sumR += t.netR;
    if (t.netR > 0) {
      gp += t.netR;
      wins += 1;
    } else {
      gl += Math.abs(t.netR);
    }
  }
  return {
    trades: arr.length,
    winRatePct: Number(((wins / arr.length) * 100).toFixed(2)),
    profitFactor: gl === 0 ? (gp > 0 ? 999 : 0) : Number((gp / gl).toFixed(4)),
    avgNetR: Number((sumR / arr.length).toFixed(4)),
    totalNetR: Number(sumR.toFixed(4))
  };
}

const strategyReports = {};
for (const id of strategyIds) {
  const items = signalsByStrategy.get(id);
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
        id: `${id}_${i}`,
        symbol: it.signal.symbol,
        strategyKey: id,
        timeframe: "1h",
        direction: it.signal.direction,
        entryTimestamp: out.entryTimestamp,
        exitTimestamp: out.exitTimestamp ?? out.entryTimestamp + HOUR_MS,
        grossReturnPct: out.grossReturnPct,
        netReturnPct: out.netReturnPct,
        realizedR: out.realizedR,
        netR: out.netR,
        resolved: out.resolved,
        ambiguous: out.ambiguous,
        eventKey: it.signal.eventKey,
        signalKey: it.signal.signalKey,
        clusterId: cid,
        clusterSeverity: clusterMap.get(cid)?.severity ?? "LOW",
        entryAtrPct: it.signal.entryAtrPct,
        btcCorrelation: it.shockFeat.btcCorrelation60,
        period: it.period,
        trendState: it.signal.regime.trendState,
        volatilityState: it.signal.regime.volatilityState
      });
    }

    const sim = simulateClusterAwarePortfolio(trades, {
      initialCapital: 10000,
      baseRiskPerTradePct: 1.0,
      maxConcurrentPositions: 5,
      onePerSymbol: true,
      cooldownAfterConsecutiveLosses: 2,
      cooldownDurationMs: 12 * HOUR_MS,
      maxPerCluster: 2,
      clusterRiskBudgetR: 1.5,
      volatilitySizing: { enabled: true, baselineAtrPct: 1.0, minScale: 0.35, maxScale: 1.0 }
    });

    const acc = sim.acceptedTrades;
    const oosAcc = acc.filter((t) => t.period === "UNTOUCHED_OOS");
    const overallM = calcMetrics(acc);
    const oosM = calcMetrics(oosAcc);

    costSensitivity[ck] = {
      resolvedSignals: trades.length,
      acceptedTrades: acc.length,
      rejectedTrades: sim.rejectedTrades.length,
      rejectionBreakdown: sim.rejectionBreakdown,
      overallProfitFactor: overallM.profitFactor,
      overallAvgNetR: overallM.avgNetR,
      compoundedReturnPct: sim.compoundedReturnPct,
      maxDrawdownPct: sim.maxDrawdownPct,
      oosTrades: oosAcc.length,
      oosProfitFactor: oosM.profitFactor,
      oosAvgNetR: oosM.avgNetR
    };
    if (ck === "cost-v2-20bps") primarySim = sim;
  }

  const acc = primarySim.acceptedTrades;
  const oosAcc = acc.filter((t) => t.period === "UNTOUCHED_OOS");
  const isAcc = acc.filter((t) => t.period === "IN_SAMPLE");
  const valAcc = acc.filter((t) => t.period === "VALIDATION");

  const wf = acc.length >= 20
    ? runRollingWalkForward(
        acc.map((t) => ({ ...t })),
        { mode: "ROLLING", trainDays: 120, valDays: 45, testDays: 45, stepDays: 45, minTestTrades: 5 }
      )
    : { evaluatedFolds: 0, positiveFolds: 0, positiveFoldPct: 0, medianTestPf: 0, meanTestAvgNetR: 0 };

  const wfRatio = wf.evaluatedFolds > 0 ? wf.positiveFolds / wf.evaluatedFolds : 0;

  const dep = acc.length >= 4
    ? analyzeTradeDependence({
        trades: acc.map((t) => ({
          signalKey: t.signalKey,
          eventKey: t.eventKey,
          symbol: t.symbol,
          entryTimestamp: t.entryTimestamp,
          netR: t.netR
        })),
        experimentsTested: 5
      })
    : { effectiveSampleSize: acc.length, uniqueClusterCount: acc.length, clusterCi95: [0, 0], blockCi95: [0, 0], adjustedSignificant: false };

  const bySymbol = {};
  for (const t of acc) {
    bySymbol[t.symbol] = bySymbol[t.symbol] ?? [];
    bySymbol[t.symbol].push(t);
  }
  const symbolMetrics = Object.fromEntries(Object.entries(bySymbol).map(([k, v]) => [k, calcMetrics(v)]));
  const activeSymbolsWithTrades = Object.keys(symbolMetrics).length;
  const positiveSymbolRatio = activeSymbolsWithTrades > 0
    ? Object.values(symbolMetrics).filter((m) => m.avgNetR > 0).length / activeSymbolsWithTrades
    : 0;

  const byRegime = {};
  for (const t of acc) {
    byRegime[t.trendState] = byRegime[t.trendState] ?? [];
    byRegime[t.trendState].push(t);
  }

  const qual = evaluateQualificationMaturity({
    candidateId: id,
    dataQualityValid: true,
    implementationValid: true,
    noLookahead: true,
    noDuplicateEventInflation: true,
    totalTrades: acc.length,
    oosTrades: oosAcc.length,
    effectiveSampleSize: dep.effectiveSampleSize,
    overallPf: calcMetrics(acc).profitFactor,
    oosPf: calcMetrics(oosAcc).profitFactor,
    oosNetExpectancy: calcMetrics(oosAcc).avgNetR,
    maxDrawdownPct: primarySim.maxDrawdownPct,
    walkForwardPositiveRatio: wfRatio,
    crossSymbolConsistent: activeSymbolsWithTrades >= 5 && positiveSymbolRatio >= 0.45,
    forwardShadowCompletedCount: 0
  });

  strategyReports[id] = {
    spec: ALPHA_STRATEGY_SPECS[id],
    rawSignals: evalCounts.rawSignalsByStrategy[id],
    costSensitivity,
    primary20bps: {
      inSample: calcMetrics(isAcc),
      validation: calcMetrics(valAcc),
      untouchedOos: calcMetrics(oosAcc),
      overall: calcMetrics(acc),
      long: calcMetrics(acc.filter((t) => t.direction === "LONG")),
      short: calcMetrics(acc.filter((t) => t.direction === "SHORT")),
      maxDrawdownPct: primarySim.maxDrawdownPct,
      compoundedReturnPct: primarySim.compoundedReturnPct,
      maxConcurrencyObserved: primarySim.maxConcurrencyObserved,
      walkForward: {
        evaluatedFolds: wf.evaluatedFolds ?? 0,
        positiveFolds: wf.positiveFolds ?? 0,
        positiveFoldRatio: Number(wfRatio.toFixed(4)),
        medianTestPf: wf.medianTestPf ?? 0,
        meanTestAvgNetR: wf.meanTestAvgNetR ?? 0
      },
      dependence: {
        effectiveSampleSize: dep.effectiveSampleSize,
        uniqueClusterCount: dep.uniqueClusterCount,
        clusterCi95: dep.clusterCi95,
        blockCi95: dep.blockCi95,
        adjustedSignificant: dep.adjustedSignificant
      },
      byTrendState: Object.fromEntries(Object.entries(byRegime).map(([k, v]) => [k, calcMetrics(v)])),
      symbolCoverageCount: activeSymbolsWithTrades,
      positiveSymbolRatio: Number(positiveSymbolRatio.toFixed(4))
    },
    qualification: qual
  };
}

const report = {
  generatedAtUtc: new Date().toISOString(),
  datasetSha256,
  evaluatedSymbolBars: evalCounts.evaluatedBars,
  rawSignalsByStrategy: evalCounts.rawSignalsByStrategy,
  strategyReports
};

fs.writeFileSync(path.join(OUT_DIR, "research_validation.json"), JSON.stringify(report, null, 2));
console.log(JSON.stringify({
  datasetSha256,
  evaluatedSymbolBars: evalCounts.evaluatedBars,
  rawSignalsByStrategy: evalCounts.rawSignalsByStrategy,
  summary: Object.fromEntries(
    strategyIds.map((id) => [
      id,
      {
        raw: evalCounts.rawSignalsByStrategy[id],
        accepted20bps: strategyReports[id].primary20bps.overall.trades,
        overallPf: strategyReports[id].primary20bps.overall.profitFactor,
        oosTrades: strategyReports[id].primary20bps.untouchedOos.trades,
        oosPf: strategyReports[id].primary20bps.untouchedOos.profitFactor,
        maxDdPct: strategyReports[id].primary20bps.maxDrawdownPct,
        wfPosRatio: strategyReports[id].primary20bps.walkForward.positiveFoldRatio,
        nEff: strategyReports[id].primary20bps.dependence.effectiveSampleSize,
        status: strategyReports[id].qualification.status,
        failedGates: strategyReports[id].qualification.failedGates
      }
    ])
  )
}, null, 2));
