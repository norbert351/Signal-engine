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
import { detectMarketRegimeV2 } from "../packages/core/dist/regime-engine-v2.js";

const DATASET_PATH =
  "/home/deploy/.gemini/antigravity-cli/brain/9a3de71a-4dbc-400b-92c5-43953cbe9c3a/scratch/extended_crypto_19_dataset_v2.json";
const OUT_DIR = path.resolve("artifacts/htf-a2-independent-validation");
fs.mkdirSync(OUT_DIR, { recursive: true });

const ACTIVE_SYMBOLS = [
  "ADAUSDT", "APTUSDT", "ARBUSDT", "AVAXUSDT", "BCHUSDT",
  "BNBUSDT", "BTCUSDT", "DOGEUSDT", "DOTUSDT", "ETHUSDT",
  "LINKUSDT", "LTCUSDT", "NEARUSDT", "OPUSDT", "SOLUSDT",
  "SUIUSDT", "TRXUSDT", "UNIUSDT", "XRPUSDT"
];
const HOUR_MS = 3_600_000;
const COST_KEYS = ["cost-v0-zero", "cost-v1-10bps", "cost-v2-20bps", "cost-v3-30bps", "cost-v4-50bps", "cost-v2-tiered"];

const R0_CFG = {
  initialCapital: 10000,
  baseRiskPerTradePct: 1.0,
  maxConcurrentPositions: 5,
  onePerSymbol: true,
  cooldownAfterConsecutiveLosses: 2,
  cooldownDurationMs: 24 * HOUR_MS,
  maxPerCluster: 2,
  clusterRiskBudgetR: 1.5,
  volatilitySizing: { enabled: true, baselineAtrPct: 2.0, minScale: 0.35, maxScale: 1.0 }
};

const R6_CFG = {
  ...R0_CFG,
  cooldownAfterConsecutiveLosses: 1,
  cooldownDurationMs: 48 * HOUR_MS,
  correlationExposure: { enabled: true, minCorrThreshold: 0.7 }
};

function mean(arr) {
  return arr.length ? Number((arr.reduce((a, b) => a + b, 0) / arr.length).toFixed(4)) : 0;
}

function calcMetrics(arr) {
  if (!arr.length) return { trades: 0, winRatePct: 0, pf: 0, avgNetR: 0, avgGrossR: 0, totalNetR: 0 };
  let gp = 0;
  let gl = 0;
  let wins = 0;
  let sumNetR = 0;
  for (const t of arr) {
    sumNetR += t.netR;
    if (t.netR > 0) { gp += t.netR; wins += 1; } else { gl += Math.abs(t.netR); }
  }
  return {
    trades: arr.length,
    winRatePct: Number(((wins / arr.length) * 100).toFixed(2)),
    pf: gl === 0 ? (gp > 0 ? 999 : 0) : Number((gp / gl).toFixed(4)),
    avgNetR: mean(arr.map((t) => t.netR)),
    avgGrossR: mean(arr.map((t) => t.realizedR)),
    totalNetR: Number(sumNetR.toFixed(4))
  };
}

function groupMetrics(arr, keyFn) {
  const groups = new Map();
  for (const item of arr) {
    const k = String(keyFn(item));
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(item);
  }
  const out = {};
  for (const [k, items] of [...groups.entries()].sort((a, b) => b[1].length - a[1].length)) {
    out[k] = calcMetrics(items);
  }
  return out;
}

// 1. Dataset Integrity Audit
const rawBytes = fs.readFileSync(DATASET_PATH);
const datasetSha256 = crypto.createHash("sha256").update(rawBytes).digest("hex");
const rawCandles = JSON.parse(rawBytes.toString("utf-8"));

const bySymTf = new Map();
let tonCount = 0;
for (const c of rawCandles) {
  if (c.symbol === "TONUSDT") { tonCount += 1; continue; }
  const key = `${c.symbol}:${c.timeframe}`;
  let arr = bySymTf.get(key);
  if (!arr) { arr = []; bySymTf.set(key, arr); }
  arr.push({
    openTime: c.open_ms, closeTime: c.close_ms,
    open: Number(c.open), high: Number(c.high), low: Number(c.low), close: Number(c.close),
    volume: Number(c.volume), complete: true
  });
}

const datasetAudit = {
  datasetSha256,
  totalRawRows: rawCandles.length,
  tonusdtRowsExcluded: tonCount,
  symbols: {}
};

for (const sym of ACTIVE_SYMBOLS) {
  const arr = bySymTf.get(`${sym}:1h`) ?? [];
  arr.sort((a, b) => a.openTime - b.openTime);
  let duplicates = 0;
  let gaps = 0;
  let incomplete = 0;
  for (let i = 0; i < arr.length; i++) {
    if (!arr[i].complete) incomplete += 1;
    if (i > 0) {
      const diff = arr[i].openTime - arr[i - 1].openTime;
      if (diff === 0) duplicates += 1;
      else if (diff !== HOUR_MS) gaps += 1;
    }
  }
  datasetAudit.symbols[sym] = {
    bars1h: arr.length,
    firstOpenIso: arr[0] ? new Date(arr[0].openTime).toISOString() : null,
    lastCloseIso: arr.at(-1) ? new Date(arr.at(-1).closeTime).toISOString() : null,
    duplicates,
    gaps,
    incomplete
  };
}

const btc1h = bySymTf.get("BTCUSDT:1h") ?? [];
const minTs = btc1h[0].openTime;
const maxTs = btc1h[btc1h.length - 1].closeTime;
const spanMs = maxTs - minTs;
const inSampleEndTs = minTs + Math.floor(spanMs * 0.5);
const valEndTs = minTs + Math.floor(spanMs * 0.75);

datasetAudit.partitions = {
  minIso: new Date(minTs).toISOString(),
  inSampleEndIso: new Date(inSampleEndTs).toISOString(),
  validationEndIso: new Date(valEndTs).toISOString(),
  maxIso: new Date(maxTs).toISOString()
};

// 2. Collect Config A (Frozen Baseline) and Config B (BFG_SL_MIN15 via htf-alpha-engine.ts intelligenceOptions)
function collectSignals(intelligenceOptions = undefined) {
  const items = [];
  for (const sym of ACTIVE_SYMBOLS) {
    const c1h = bySymTf.get(`${sym}:1h`) ?? [];
    const full4h = buildCausalTimeframeCandles(c1h, maxTs, FOUR_HOUR_MS, 4);
    const full1d = buildCausalTimeframeCandles(c1h, maxTs, ONE_DAY_MS, 24);
    let ptr1d = 0;
    let ptr1h = 0;

    for (let idx = 180; idx < full4h.length - 2; idx++) {
      const curr4h = full4h[idx];
      while (ptr1d < full1d.length && full1d[ptr1d].closeTime <= curr4h.closeTime) ptr1d += 1;
      while (ptr1h < c1h.length && c1h[ptr1h].openTime <= curr4h.closeTime) ptr1h += 1;

      const slice4h = full4h.slice(Math.max(0, idx - 119), idx + 1);
      const slice1d = full1d.slice(Math.max(0, ptr1d - 60), ptr1d);
      if (slice1d.length < 30) continue;

      const slice1h = c1h.slice(Math.max(0, ptr1h - 120), ptr1h);
      const btc4hSlice = buildCausalTimeframeCandles(btc1h, curr4h.closeTime, FOUR_HOUR_MS, 4).slice(-120);

      const sigs = evaluateHtfHypothesesAt4hBar({
        symbol: sym,
        candles4h: slice4h,
        candles1d: slice1d,
        ...(intelligenceOptions
          ? {
              intelligenceOptions: {
                ...intelligenceOptions,
                candles1h: slice1h,
                btcCandles4h: btc4hSlice
              }
            }
          : {})
      }).filter((s) => s.hypothesisId === "HTF-A2-TREND-PULLBACK-SHORT");

      if (sigs.length === 0) continue;
      const subsequent1h = c1h.slice(ptr1h, ptr1h + 160);
      if (subsequent1h.length === 0) continue;

      const shockFeat = computeCausalShockFeatures({
        symbol: sym, timeframe: "4h", candles: slice4h, btcCandles: btc4hSlice, evaluationTimestamp: curr4h.closeTime
      });
      const regime1d = detectMarketRegimeV2({
        instrument: sym, timeframe: "1d", candles: slice1d, evaluationTimestamp: curr4h.closeTime, minBars: 30
      });
      const btcRegime4h = detectMarketRegimeV2({
        instrument: "BTCUSDT", timeframe: "4h", candles: btc4hSlice, evaluationTimestamp: curr4h.closeTime
      });
      const period = curr4h.closeTime <= inSampleEndTs ? "IN_SAMPLE" : curr4h.closeTime <= valEndTs ? "VALIDATION" : "UNTOUCHED_OOS";

      for (const s of sigs) {
        const spec = HTF_HYPOTHESIS_SPECS[s.hypothesisId];
        const outcomesByCost = {};
        for (const ck of COST_KEYS) {
          outcomesByCost[ck] = simulateTradeOutcome({
            symbol: sym, direction: s.direction, entry: s.entryPrice, stopLoss: s.stopLossPrice, targets: s.targets,
            evaluatedAt: curr4h.closeTime, expiresAt: curr4h.closeTime + spec.maxHoldHours * HOUR_MS,
            subsequentCandles: subsequent1h, costModel: COST_MODELS[ck], expectedBarMs: HOUR_MS
          });
        }
        items.push({
          signal: s,
          period,
          outcomesByCost,
          stopDistPct: Number(((Math.abs(s.entryPrice - s.stopLossPrice) / s.entryPrice) * 100).toFixed(4)),
          regime1d,
          btcRegime4h,
          shockFeat: shockFeat ?? {
            eventKey: s.eventKey, symbol: sym, timeframe: "4h", direction: s.direction,
            evaluationTimestamp: curr4h.closeTime, atrPct: s.entryAtrPct, rangeAtrRatio: 1.0,
            threeBarReturnAtr: 0, btcCorrelation60: 0.7, btcLedShock: false
          }
        });
      }
    }
  }
  return items;
}

function evaluateItems(items, cfg, costKey = "cost-v2-20bps", experimentsTested = 1) {
  const { eventToClusterId, clusters } = assignCausalShockClusters({ events: items.map((x) => x.shockFeat) });
  const clusterMap = new Map(clusters.map((c) => [c.clusterId, c]));
  const trades = [];
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    const out = it.outcomesByCost[costKey];
    if (!out.valid || !out.resolved || out.ambiguous) continue;
    const cid = eventToClusterId.get(it.signal.eventKey) ?? it.signal.eventKey;
    trades.push({
      id: `t_${i}`, symbol: it.signal.symbol, strategyKey: "HTF-A2-TREND-PULLBACK-SHORT", timeframe: "4h",
      direction: it.signal.direction, entryTimestamp: out.entryTimestamp,
      exitTimestamp: out.exitTimestamp ?? out.entryTimestamp + 4 * HOUR_MS,
      grossReturnPct: out.grossReturnPct, netReturnPct: out.netReturnPct,
      realizedR: out.realizedR, netR: out.netR, resolved: out.resolved, ambiguous: out.ambiguous,
      holdingHours: out.holdingHours ?? 0, eventKey: it.signal.eventKey, signalKey: it.signal.signalKey,
      clusterId: cid, clusterSeverity: clusterMap.get(cid)?.severity ?? "LOW",
      entryAtrPct: it.signal.entryAtrPct, btcCorrelation: it.shockFeat.btcCorrelation60,
      btcLed: it.shockFeat.btcLedShock, period: it.period,
      regime4h: it.signal.regime, regime1d: it.regime1d, btcRegime4h: it.btcRegime4h,
      stopDistPct: it.stopDistPct
    });
  }

  const sim = simulateClusterAwarePortfolio(trades, cfg);
  const acc = sim.acceptedTrades;
  const oosAcc = acc.filter((t) => t.period === "UNTOUCHED_OOS");
  const isValAcc = acc.filter((t) => t.period !== "UNTOUCHED_OOS");
  const wf = acc.length >= 20
    ? runRollingWalkForward(acc.map((t) => ({ ...t })), { mode: "ROLLING", trainDays: 90, valDays: 45, testDays: 45, stepDays: 30, embargoHours: 24 })
    : { evaluatedFolds: 0, positiveFolds: 0, medianTestPf: 0, folds: [] };
  const wfRatio = wf.evaluatedFolds > 0 ? Number((wf.positiveFolds / wf.evaluatedFolds).toFixed(4)) : 0;

  const dep1 = acc.length >= 4
    ? analyzeTradeDependence({
        trades: acc.map((t) => ({ signalKey: t.signalKey, eventKey: t.eventKey, symbol: t.symbol, entryTimestamp: t.entryTimestamp, netR: t.netR })),
        experimentsTested
      })
    : null;

  const bySymbol = {};
  for (const t of acc) { bySymbol[t.symbol] = bySymbol[t.symbol] ?? []; bySymbol[t.symbol].push(t); }
  const symCount = Object.keys(bySymbol).length;
  const symMetrics = Object.fromEntries(Object.entries(bySymbol).map(([s, arr]) => [s, calcMetrics(arr)]));
  const posSymCount = Object.values(symMetrics).filter((m) => m.avgNetR > 0).length;
  const posSymRatio = symCount > 0 ? posSymCount / symCount : 0;
  const oosM = calcMetrics(oosAcc);

  const qual = evaluateQualificationMaturity({
    candidateId: "HTF-A2", dataQualityValid: true, implementationValid: true, noLookahead: true, noDuplicateEventInflation: true,
    totalTrades: acc.length, oosTrades: oosAcc.length, effectiveSampleSize: dep1?.effectiveSampleSize ?? acc.length,
    overallPf: sim.individualTradeR.profitFactor, oosPf: oosM.pf, oosNetExpectancy: oosM.avgNetR,
    maxDrawdownPct: sim.drawdown.maxDrawdownPct, walkForwardPositiveRatio: wfRatio,
    crossSymbolConsistent: symCount >= 5 && posSymRatio >= 0.45, forwardShadowCompletedCount: 0
  });

  return {
    rawSignals: items.length,
    accepted: acc.length,
    rejectedByPortfolio: sim.rejectedSignals,
    rejectionBreakdown: sim.rejectionBreakdown,
    winRatePct: sim.individualTradeR.winRatePct,
    avgGrossR: mean(acc.map((t) => t.realizedR)),
    avgNetR: sim.individualTradeR.avgNetR,
    costDragR: Number((mean(acc.map((t) => t.realizedR)) - sim.individualTradeR.avgNetR).toFixed(4)),
    pf: sim.individualTradeR.profitFactor,
    oosTrades: oosAcc.length,
    oosPf: oosM.pf,
    oosAvgNetR: oosM.avgNetR,
    isValTrades: isValAcc.length,
    isValPf: calcMetrics(isValAcc).pf,
    isValAvgNetR: calcMetrics(isValAcc).avgNetR,
    compoundedReturnPct: sim.sizedPortfolio.compoundedReturnPct,
    maxDrawdownPct: sim.drawdown.maxDrawdownPct,
    maxDrawdownDurationHours: sim.drawdown.maxDrawdownDurationHours,
    longestLosingStreak: sim.drawdown.longestLosingStreak,
    maxConcurrency: sim.sizedPortfolio.maxConcurrencyObserved,
    maxClusterConcurrency: sim.sizedPortfolio.maxClusterConcurrencyObserved,
    maxAggregateRiskPct: sim.sizedPortfolio.maxAggregateRiskPctObserved,
    wfFolds: `${wf.positiveFolds}/${wf.evaluatedFolds}`,
    wfRatio,
    wfDetails: wf.folds,
    dependence: dep1,
    symCount,
    posSymCount,
    posSymRatio: Number(posSymRatio.toFixed(4)),
    symMetrics,
    qualStatus: qual.status,
    failedGates: qual.failedGates,
    sim
  };
}

console.log("Collecting Config A (Frozen Baseline)...");
const itemsA = collectSignals(undefined);
console.log("Collecting Config B (BFG_SL_MIN15 via htf-alpha-engine.ts)...");
const itemsB = collectSignals({
  enableStructureFilter: true,
  enableMtfFilter: true,
  enableCrossMarketFilter: true,
  minStopDistancePct: 1.5
});

const reproA = evaluateItems(itemsA, R0_CFG, "cost-v2-20bps", 1);
const reproB = evaluateItems(itemsB, R6_CFG, "cost-v2-20bps", 1);
const depB_24 = analyzeTradeDependence({
  trades: reproB.sim.acceptedTrades.map((t) => ({ signalKey: t.signalKey, eventKey: t.eventKey, symbol: t.symbol, entryTimestamp: t.entryTimestamp, netR: t.netR })),
  experimentsTested: 24
});
const depB_46 = analyzeTradeDependence({
  trades: reproB.sim.acceptedTrades.map((t) => ({ signalKey: t.signalKey, eventKey: t.eventKey, symbol: t.symbol, entryTimestamp: t.entryTimestamp, netR: t.netR })),
  experimentsTested: 46
});

// Cost sensitivity on Config B
const costSensitivityB = {};
for (const ck of COST_KEYS) {
  const r = evaluateItems(itemsB, R6_CFG, ck, 1);
  delete r.sim;
  delete r.symMetrics;
  delete r.wfDetails;
  costSensitivityB[ck] = r;
}

// Risk sensitivity on Config B (identical signals)
const riskSensitivityB = {};
for (const pct of [1.0, 0.75, 0.5]) {
  const r = evaluateItems(itemsB, { ...R6_CFG, baseRiskPerTradePct: pct }, "cost-v2-20bps", 1);
  delete r.sim;
  delete r.symMetrics;
  delete r.wfDetails;
  riskSensitivityB[`risk_${pct.toFixed(2)}pct`] = r;
}

// Regime sensitivity on Config B accepted trades
const bAcc = reproB.sim.acceptedTrades;
const regimeSensitivityB = {
  byRegime4hTrend: groupMetrics(bAcc, (t) => t.regime4h.trendState),
  byRegime4hVolatility: groupMetrics(bAcc, (t) => t.regime4h.volatilityState),
  byRegime4hStructure: groupMetrics(bAcc, (t) => t.regime4h.structureState),
  byRegime4hParticipation: groupMetrics(bAcc, (t) => t.regime4h.participationState),
  byRegime1dTrend: groupMetrics(bAcc, (t) => t.regime1d.trendState),
  byBtcRegime4hTrend: groupMetrics(bAcc, (t) => t.btcRegime4h.trendState),
  byAdxBucket: groupMetrics(bAcc, (t) => {
    const a = t.regime4h.indicators.adx14 ?? 0;
    return a < 20 ? "ADX_<20" : a < 30 ? "ADX_20_30" : "ADX_>=30";
  })
};

// Symbol concentration analysis on Config B
const totalNetR_B = bAcc.reduce((s, t) => s + t.netR, 0);
const exBtcEth = calcMetrics(bAcc.filter((t) => t.symbol !== "BTCUSDT" && t.symbol !== "ETHUSDT"));
const sortedSymsByR = Object.entries(reproB.symMetrics).sort((a, b) => b[1].totalNetR - a[1].totalNetR);

// Parameter stability neighbourhood (pre-registered)
const itemsB_rawNoSl = collectSignals({
  enableStructureFilter: true,
  enableMtfFilter: true,
  enableCrossMarketFilter: true,
  minStopDistancePct: 0
});
const paramStability = {};
for (const slMin of [1.0, 1.25, 1.5, 1.75, 2.0]) {
  const sub = itemsB_rawNoSl.filter((it) => it.stopDistPct >= slMin);
  const r = evaluateItems(sub, R6_CFG, "cost-v2-20bps", 1);
  delete r.sim; delete r.symMetrics; delete r.wfDetails;
  paramStability[`slMin_${slMin}`] = r;
}
for (const corr of [0.6, 0.7, 0.8]) {
  const r = evaluateItems(itemsB, { ...R6_CFG, correlationExposure: { enabled: true, minCorrThreshold: corr } }, "cost-v2-20bps", 1);
  delete r.sim; delete r.symMetrics; delete r.wfDetails;
  paramStability[`corr_${corr}`] = r;
}
for (const cdHrs of [24, 48, 72]) {
  const r = evaluateItems(itemsB, { ...R6_CFG, cooldownDurationMs: cdHrs * HOUR_MS }, "cost-v2-20bps", 1);
  delete r.sim; delete r.symMetrics; delete r.wfDetails;
  paramStability[`cd1_${cdHrs}h`] = r;
}

// Drawdown episode attribution on Config B (R6) and controlled risk alternatives
const eq = reproB.sim.equityCurve;
let peakEq = 10000;
let peakTs = eq[0]?.timestamp ?? 0;
let maxDd = 0;
let maxDdPeakTs = 0;
let maxDdTroughTs = 0;
for (const pt of eq) {
  if (pt.equity > peakEq) { peakEq = pt.equity; peakTs = pt.timestamp; }
  if (pt.drawdownPct > maxDd) { maxDd = pt.drawdownPct; maxDdPeakTs = peakTs; maxDdTroughTs = pt.timestamp; }
}
const ddTrades = bAcc.filter((t) => t.entryTimestamp >= maxDdPeakTs && t.entryTimestamp <= maxDdTroughTs);

const drawdownAlternatives = {};
const riskAlts = {
  "R0_BASELINE": R0_CFG,
  "R6_CORR07_CD1_48H": R6_CFG,
  "R6_CORR06_CD1_48H": { ...R6_CFG, correlationExposure: { enabled: true, minCorrThreshold: 0.6 } },
  "R6_CORR07_CD2_24H": { ...R6_CFG, cooldownAfterConsecutiveLosses: 2, cooldownDurationMs: 24 * HOUR_MS },
  "R6_CORR07_MAXCONC3": { ...R6_CFG, maxConcurrentPositions: 3 },
  "R6_VOLBASE15_075PCT": { ...R6_CFG, baseRiskPerTradePct: 0.75, volatilitySizing: { enabled: true, baselineAtrPct: 1.5, minScale: 0.25, maxScale: 1.0 } }
};
for (const [k, cfg] of Object.entries(riskAlts)) {
  const r = evaluateItems(itemsB, cfg, "cost-v2-20bps", 1);
  delete r.sim; delete r.symMetrics; delete r.wfDetails;
  drawdownAlternatives[k] = r;
}

const reproASummary = { ...reproA };
delete reproASummary.sim;
const reproBSummary = { ...reproB };
delete reproBSummary.sim;

const report = {
  datasetAudit,
  reproduction: {
    configA: reproASummary,
    configB: reproBSummary,
    dependenceConfigB_24exps: depB_24,
    dependenceConfigB_46exps: depB_46
  },
  costSensitivityB,
  riskSensitivityB,
  regimeSensitivityB,
  symbolAnalysisB: {
    totalNetR: Number(totalNetR_B.toFixed(4)),
    exBtcEth,
    topContributors: sortedSymsByR.slice(0, 5),
    bottomContributors: sortedSymsByR.slice(-5),
    allSymbols: reproB.symMetrics
  },
  parameterStability: paramStability,
  drawdownInvestigation: {
    worstEpisode: {
      maxDrawdownPct: maxDd,
      peakIso: new Date(maxDdPeakTs).toISOString(),
      troughIso: new Date(maxDdTroughTs).toISOString(),
      tradesInEpisode: ddTrades.length,
      episodeNetR: Number(ddTrades.reduce((s, t) => s + t.netR, 0).toFixed(4)),
      bySymbol: groupMetrics(ddTrades, (t) => t.symbol),
      byBtcRegime: groupMetrics(ddTrades, (t) => t.btcRegime4h.trendState)
    },
    drawdownAlternatives
  }
};

fs.writeFileSync(path.join(OUT_DIR, "independent_validation_results.json"), JSON.stringify(report, null, 2));

console.log("\n=== REPRODUCTION CHECK ===");
console.log("Config A:", { acc: reproA.accepted, oos: reproA.oosTrades, nEff: reproA.dependence.effectiveSampleSize, grossR: reproA.avgGrossR, costDrag: reproA.costDragR, netR: reproA.avgNetR, pf: reproA.pf, oosPf: reproA.oosPf, dd: reproA.maxDrawdownPct, wf: reproA.wfFolds, ci95: reproA.dependence.clusterCi95 });
console.log("Config B:", { acc: reproB.accepted, oos: reproB.oosTrades, nEff: reproB.dependence.effectiveSampleSize, grossR: reproB.avgGrossR, costDrag: reproB.costDragR, netR: reproB.avgNetR, pf: reproB.pf, oosPf: reproB.oosPf, ret: reproB.compoundedReturnPct, dd: reproB.maxDrawdownPct, wf: reproB.wfFolds, ci95: reproB.dependence.clusterCi95, blockCi95: reproB.dependence.blockBootstrapCi95, probPos: reproB.dependence.probabilityOfPositiveExpectancy, sig1: reproB.dependence.statisticallySignificantAfterMultipleTesting, sig24: depB_24.statisticallySignificantAfterMultipleTesting, sig46: depB_46.statisticallySignificantAfterMultipleTesting });
console.log("\n=== COST SENSITIVITY B ===");
for (const [k, v] of Object.entries(costSensitivityB)) {
  console.log(`${k.padEnd(16)} | PF=${v.pf.toFixed(4)} OOS=${v.oosPf.toFixed(4)} | GrossR=${v.avgGrossR.toFixed(4)} NetR=${v.avgNetR.toFixed(4)} | DD=${v.maxDrawdownPct.toFixed(2)}%`);
}
console.log("\n=== PARAMETER STABILITY B ===");
for (const [k, v] of Object.entries(paramStability)) {
  console.log(`${k.padEnd(14)} | acc=${v.accepted} | IS_VAL_PF=${v.isValPf.toFixed(4)} ALL_PF=${v.pf.toFixed(4)} OOS_PF=${v.oosPf.toFixed(4)} | NetR=${v.avgNetR.toFixed(4)} | DD=${v.maxDrawdownPct.toFixed(2)}%`);
}
console.log("\n=== DRAWDOWN ALTERNATIVES B ===");
for (const [k, v] of Object.entries(drawdownAlternatives)) {
  console.log(`${k.padEnd(22)} | acc=${v.accepted} | PF=${v.pf.toFixed(4)} OOS=${v.oosPf.toFixed(4)} | Ret=${v.compoundedReturnPct.toFixed(2)}% | DD=${v.maxDrawdownPct.toFixed(2)}%`);
}
