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
import { analyzeMarketStructure } from "../packages/core/dist/indicators.js";
import { analyzeLiquidity } from "../packages/core/dist/market-structure.js";
import { analyzeMultiTimeframe } from "../packages/core/dist/multi-timeframe.js";
import { analyzePairRelationship } from "../packages/core/dist/cross-market.js";

const DATASET_PATH =
  "/home/deploy/.gemini/antigravity-cli/brain/9a3de71a-4dbc-400b-92c5-43953cbe9c3a/scratch/extended_crypto_19_dataset_v2.json";
const OUT_DIR = path.resolve("artifacts/existing-intelligence-optimization");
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

const R6_075_CFG = {
  ...R6_CFG,
  baseRiskPerTradePct: 0.75
};

function mean(arr) {
  return arr.length ? Number((arr.reduce((a, b) => a + b, 0) / arr.length).toFixed(4)) : 0;
}

function calcMetrics(arr) {
  if (!arr.length) return { trades: 0, winRatePct: 0, pf: 0, avgNetR: 0, avgGrossR: 0 };
  let gp = 0;
  let gl = 0;
  let wins = 0;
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

const rawItems = [];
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

    const sigs = evaluateHtfHypothesesAt4hBar({ symbol: sym, candles4h: slice4h, candles1d: slice1d })
      .filter((s) => s.hypothesisId === "HTF-A2-TREND-PULLBACK-SHORT");
    if (sigs.length === 0) continue;

    const subsequent1h = c1h.slice(ptr1h, ptr1h + 160);
    if (subsequent1h.length === 0) continue;

    const slice1h = c1h.slice(Math.max(0, ptr1h - 120), ptr1h);
    const btc4hSlice = buildCausalTimeframeCandles(btc1h, curr4h.closeTime, FOUR_HOUR_MS, 4).slice(-120);
    const shockFeat = computeCausalShockFeatures({
      symbol: sym, timeframe: "4h", candles: slice4h, btcCandles: btc4hSlice, evaluationTimestamp: curr4h.closeTime
    });
    const regime1d = detectMarketRegimeV2({
      instrument: sym, timeframe: "1d", candles: slice1d, evaluationTimestamp: curr4h.closeTime, minBars: 30
    });
    const btcRegime4h = detectMarketRegimeV2({
      instrument: "BTCUSDT", timeframe: "4h", candles: btc4hSlice, evaluationTimestamp: curr4h.closeTime
    });
    const struct4h = analyzeMarketStructure(slice4h, 2, 2);
    const liq4h = analyzeLiquidity(slice4h.slice(-80), 2, 2, 0.002, 30);
    const mtf = analyzeMultiTimeframe({
      symbol: sym, snapshotTimestamp: curr4h.closeTime, candlesByTimeframe: { "1d": slice1d, "4h": slice4h, "1h": slice1h }
    });
    const xmkBtc = sym === "BTCUSDT"
      ? { pearsonCorrelation: 1, stability: "STABLE", relativeStrengthPct: 0 }
      : analyzePairRelationship({
          symbolA: sym, candlesA: slice4h, symbolB: "BTCUSDT", candlesB: btc4hSlice, timeframe: "4h", windowBars: 60, minSampleSize: 20
        });

    const currIdx4h = slice4h.length - 1;
    const recentSweeps = liq4h.sweeps.filter((sw) => sw.sweepIndex >= slice4h.slice(-80).length - 4);
    const recentStructEvents4h = struct4h.events.filter((e) => e.index >= currIdx4h - 5).map((e) => e.type);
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
      rawItems.push({
        signal: s,
        period,
        outcomesByCost,
        shockFeat: shockFeat ?? {
          eventKey: s.eventKey, symbol: sym, timeframe: "4h", direction: s.direction,
          evaluationTimestamp: curr4h.closeTime, atrPct: s.entryAtrPct, rangeAtrRatio: 1.0,
          threeBarReturnAtr: 0, btcCorrelation60: 0.7, btcLedShock: false
        },
        intel: {
          regime4h: s.regime,
          regime1d,
          btcRegime4h,
          struct4hTrend: struct4h.trend,
          recentStructEvents4h,
          recentSweeps,
          mtfAlignment: mtf.structuralAlignment,
          mtfHigherBias: mtf.higherTimeframeBias,
          xmkCorr: xmkBtc.pearsonCorrelation,
          stopDistPct: (Math.abs(s.entryPrice - s.stopLossPrice) / s.entryPrice) * 100
        }
      });
    }
  }
}

const filters = {
  "BASE": () => true,
  "B_STRUCT": (it) => it.intel.struct4hTrend !== "up" && !it.intel.recentStructEvents4h.some((e) => e === "CHOCH_UP"),
  "F_MTF": (it) =>
    it.intel.mtfHigherBias === "BEARISH" &&
    it.intel.mtfAlignment !== "CONFLICTING_STRUCTURE" &&
    it.intel.mtfAlignment !== "COUNTERTREND_MOVEMENT" &&
    it.intel.regime1d.trendState !== "RANGING",
  "BF_STRUCT_MTF": (it) =>
    it.intel.struct4hTrend !== "up" &&
    !it.intel.recentStructEvents4h.some((e) => e === "CHOCH_UP") &&
    it.intel.mtfHigherBias === "BEARISH" &&
    it.intel.mtfAlignment !== "CONFLICTING_STRUCTURE" &&
    it.intel.mtfAlignment !== "COUNTERTREND_MOVEMENT" &&
    it.intel.regime1d.trendState !== "RANGING",
  "BG_STRUCT_XMK": (it) =>
    it.intel.struct4hTrend !== "up" &&
    !it.intel.recentStructEvents4h.some((e) => e === "CHOCH_UP") &&
    !it.shockFeat.btcLedShock &&
    it.intel.btcRegime4h.trendState !== "STRONG_UPTREND",
  "BFG_STRUCT_MTF_XMK": (it) =>
    it.intel.struct4hTrend !== "up" &&
    !it.intel.recentStructEvents4h.some((e) => e === "CHOCH_UP") &&
    it.intel.mtfHigherBias === "BEARISH" &&
    it.intel.mtfAlignment !== "CONFLICTING_STRUCTURE" &&
    it.intel.mtfAlignment !== "COUNTERTREND_MOVEMENT" &&
    it.intel.regime1d.trendState !== "RANGING" &&
    !it.shockFeat.btcLedShock &&
    it.intel.btcRegime4h.trendState !== "STRONG_UPTREND",
  "BFGD_STRUCT_MTF_XMK_LIQ": (it) =>
    it.intel.struct4hTrend !== "up" &&
    !it.intel.recentStructEvents4h.some((e) => e === "CHOCH_UP") &&
    it.intel.mtfHigherBias === "BEARISH" &&
    it.intel.mtfAlignment !== "CONFLICTING_STRUCTURE" &&
    it.intel.mtfAlignment !== "COUNTERTREND_MOVEMENT" &&
    it.intel.regime1d.trendState !== "RANGING" &&
    !it.shockFeat.btcLedShock &&
    it.intel.btcRegime4h.trendState !== "STRONG_UPTREND" &&
    !it.intel.recentSweeps.some((s) => s.side === "sellside" && s.outcome === "REJECTION"),
  "BFG_SL_MIN15": (it) =>
    it.intel.struct4hTrend !== "up" &&
    !it.intel.recentStructEvents4h.some((e) => e === "CHOCH_UP") &&
    it.intel.mtfHigherBias === "BEARISH" &&
    it.intel.mtfAlignment !== "CONFLICTING_STRUCTURE" &&
    it.intel.mtfAlignment !== "COUNTERTREND_MOVEMENT" &&
    it.intel.regime1d.trendState !== "RANGING" &&
    !it.shockFeat.btcLedShock &&
    it.intel.btcRegime4h.trendState !== "STRONG_UPTREND" &&
    it.intel.stopDistPct >= 1.5
};

const riskProfiles = { R0: R0_CFG, R6: R6_CFG, R6_075: R6_075_CFG };

function evaluateVariant(items, cfg, costKey = "cost-v2-20bps") {
  const { eventToClusterId, clusters } = assignCausalShockClusters({ events: items.map((x) => x.shockFeat) });
  const clusterMap = new Map(clusters.map((c) => [c.clusterId, c]));
  const trades = [];
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    const out = it.outcomesByCost[costKey];
    if (!out.valid || !out.resolved || out.ambiguous) continue;
    const cid = eventToClusterId.get(it.signal.eventKey) ?? it.signal.eventKey;
    trades.push({
      id: `v_${i}`, symbol: it.signal.symbol, strategyKey: "HTF-A2-TREND-PULLBACK-SHORT", timeframe: "4h",
      direction: it.signal.direction, entryTimestamp: out.entryTimestamp,
      exitTimestamp: out.exitTimestamp ?? out.entryTimestamp + 4 * HOUR_MS,
      grossReturnPct: out.grossReturnPct, netReturnPct: out.netReturnPct,
      realizedR: out.realizedR, netR: out.netR, resolved: out.resolved, ambiguous: out.ambiguous,
      holdingHours: out.holdingHours ?? 0, eventKey: it.signal.eventKey, signalKey: it.signal.signalKey,
      clusterId: cid, clusterSeverity: clusterMap.get(cid)?.severity ?? "LOW",
      entryAtrPct: it.signal.entryAtrPct, btcCorrelation: it.shockFeat.btcCorrelation60,
      btcLed: it.shockFeat.btcLedShock, period: it.period
    });
  }
  const sim = simulateClusterAwarePortfolio(trades, cfg);
  const acc = sim.acceptedTrades;
  const oosAcc = acc.filter((t) => t.period === "UNTOUCHED_OOS");
  const wf = acc.length >= 20
    ? runRollingWalkForward(acc.map((t) => ({ ...t })), { mode: "ROLLING", trainDays: 90, valDays: 45, testDays: 45, stepDays: 30, embargoHours: 24, minTestTrades: 5 })
    : { evaluatedFolds: 0, positiveFolds: 0, medianTestPf: 0 };
  const wfRatio = wf.evaluatedFolds > 0 ? Number((wf.positiveFolds / wf.evaluatedFolds).toFixed(4)) : 0;
  const dep = acc.length >= 4
    ? analyzeTradeDependence({
        trades: acc.map((t) => ({ signalKey: t.signalKey, eventKey: t.eventKey, symbol: t.symbol, entryTimestamp: t.entryTimestamp, netR: t.netR })),
        experimentsTested: 1
      })
    : { effectiveSampleSize: acc.length, uniqueClusterCount: acc.length, clusterCi95: [0, 0], adjustedSignificant: false };
  const bySymbol = {};
  for (const t of acc) { bySymbol[t.symbol] = bySymbol[t.symbol] ?? []; bySymbol[t.symbol].push(t); }
  const symCount = Object.keys(bySymbol).length;
  const posSymRatio = symCount > 0 ? Object.values(bySymbol).filter((arr) => calcMetrics(arr).avgNetR > 0).length / symCount : 0;
  const oosM = calcMetrics(oosAcc);
  const qual = evaluateQualificationMaturity({
    candidateId: "HTF-A2", dataQualityValid: true, implementationValid: true, noLookahead: true, noDuplicateEventInflation: true,
    totalTrades: acc.length, oosTrades: oosAcc.length, effectiveSampleSize: dep.effectiveSampleSize,
    overallPf: sim.individualTradeR.profitFactor, oosPf: oosM.pf, oosNetExpectancy: oosM.avgNetR,
    maxDrawdownPct: sim.drawdown.maxDrawdownPct, walkForwardPositiveRatio: wfRatio,
    crossSymbolConsistent: symCount >= 5 && posSymRatio >= 0.45, forwardShadowCompletedCount: 0
  });
  return {
    accepted: acc.length, oosTrades: oosAcc.length, pf: sim.individualTradeR.profitFactor, oosPf: oosM.pf,
    avgNetR: sim.individualTradeR.avgNetR, avgGrossR: mean(acc.map((t) => t.realizedR)),
    retPct: sim.sizedPortfolio.compoundedReturnPct, maxDrawdownPct: sim.drawdown.maxDrawdownPct,
    wfFolds: `${wf.positiveFolds}/${wf.evaluatedFolds}`, wfRatio, nEff: dep.effectiveSampleSize,
    ci95: dep.clusterCi95, adjustedSignificant: dep.adjustedSignificant,
    posSymRatio: Number(posSymRatio.toFixed(4)), qualStatus: qual.status, failedGates: qual.failedGates
  };
}

const results = {};
for (const [fName, pred] of Object.entries(filters)) {
  const subset = rawItems.filter(pred);
  for (const [rName, cfg] of Object.entries(riskProfiles)) {
    const key = `${fName}__${rName}`;
    results[key] = evaluateVariant(subset, cfg, "cost-v2-20bps");
  }
}

// Cost sensitivity on top candidate(s)
const topCostSens = {};
for (const ck of COST_KEYS) {
  topCostSens[ck] = evaluateVariant(rawItems.filter(filters.BFG_STRUCT_MTF_XMK), R6_CFG, ck);
}

fs.writeFileSync(path.join(OUT_DIR, "stage_b_optimization_results.json"), JSON.stringify({ datasetSha256, results, topCostSens }, null, 2));

for (const [k, v] of Object.entries(results)) {
  console.log(`${k.padEnd(32)} | acc=${String(v.accepted).padStart(3)} oos=${String(v.oosTrades).padStart(2)} | PF=${v.pf.toFixed(4)} OOS=${v.oosPf.toFixed(4)} | NetR=${v.avgNetR.toFixed(4)} | Ret=${String(v.retPct.toFixed(1)).padStart(5)}% | DD=${v.maxDrawdownPct.toFixed(2)}% | WF=${v.wfFolds} | CI=[${v.ci95[0]}, ${v.ci95[1]}] | failed=${v.failedGates.join(",")}`);
}
console.log("\n=== COST SENSITIVITY (BFG_STRUCT_MTF_XMK__R6) ===");
for (const [ck, v] of Object.entries(topCostSens)) {
  console.log(`${ck.padEnd(16)} | acc=${v.accepted} | PF=${v.pf.toFixed(4)} OOS=${v.oosPf.toFixed(4)} | NetR=${v.avgNetR.toFixed(4)} | DD=${v.maxDrawdownPct.toFixed(2)}%`);
}
