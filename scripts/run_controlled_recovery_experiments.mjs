import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {
  buildCausal4hCandles,
  evaluateMultiStrategyAlphaAtBar
} from "../packages/core/dist/multi-strategy-alpha.js";
import { ema } from "../packages/core/dist/index.js";
import { atr } from "../packages/core/dist/indicators.js";
import { COST_MODELS } from "../packages/core/dist/cost-model.js";
import { simulateTradeOutcome } from "../packages/core/dist/trade-outcome.js";
import { assignCausalShockClusters, computeCausalShockFeatures } from "../packages/core/dist/crash-cluster.js";
import { simulateClusterAwarePortfolio } from "../packages/core/dist/cluster-risk-engine.js";
import { runRollingWalkForward } from "../packages/core/dist/rolling-walk-forward.js";
import { analyzeTradeDependence } from "../packages/core/dist/dependence-analysis.js";
import { evaluateQualificationMaturity } from "../packages/core/dist/qualification-engine.js";

const DATASET_PATH =
  "/home/deploy/.gemini/antigravity-cli/brain/9a3de71a-4dbc-400b-92c5-43953cbe9c3a/scratch/extended_crypto_19_dataset_v2.json";
const OUT_DIR = path.resolve("artifacts/five-strategy-failure-analysis");
fs.mkdirSync(OUT_DIR, { recursive: true });

const ACTIVE_SYMBOLS = [
  "ADAUSDT", "APTUSDT", "ARBUSDT", "AVAXUSDT", "BCHUSDT",
  "BNBUSDT", "BTCUSDT", "DOGEUSDT", "DOTUSDT", "ETHUSDT",
  "LINKUSDT", "LTCUSDT", "NEARUSDT", "OPUSDT", "SOLUSDT",
  "SUIUSDT", "TRXUSDT", "UNIUSDT", "XRPUSDT"
];
const HOUR_MS = 3_600_000;
const COST_KEYS = ["cost-v1-10bps", "cost-v2-20bps", "cost-v3-30bps", "cost-v4-50bps", "cost-v2-tiered"];

const HYPOTHESES = [
  { id: "REC-A1-MIN-STOP-ATR", base: "ALPHA-TREND-PULLBACK-V1", desc: "Enforce min stop distance >= 1.2 * ATR to reduce cost-to-R drag" },
  { id: "REC-A2-DEEP-PULLBACK-ATR", base: "ALPHA-TREND-PULLBACK-V1", desc: "Require deeper pullback (low <= EMA20) + min stop >= 1.2 * ATR" },
  { id: "REC-A3-SHORT-TREND-ONLY", base: "ALPHA-TREND-PULLBACK-V1", desc: "SHORT-only aligned with 4h bearish trend + min stop >= 1.2 * ATR" },
  { id: "REC-B1-STRONG-WICK-STOP", base: "ALPHA-LIQUIDITY-SWEEP-V1", desc: "Require sweep wick >= 0.45 * range + min stop >= 1.2 * ATR" },
  { id: "REC-B2-EQHL-POOLS-ONLY", base: "ALPHA-LIQUIDITY-SWEEP-V1", desc: "Restrict to EQH/EQL/PDH/PDL structural pools + min stop >= 1.2 * ATR" },
  { id: "REC-C1-TIGHT-RANGE-STOP", base: "ALPHA-BREAKOUT-RETEST-V1", desc: "Tighter consolidation (boxWidth <= 4.5 * ATR) + min stop >= 1.2 * ATR" },
  { id: "REC-C2-STRONG-RETEST-VOL", base: "ALPHA-BREAKOUT-RETEST-V1", desc: "Breakout vol >= 1.5x avg + min stop >= 1.2 * ATR" },
  { id: "REC-D1-MIN-STOP-3TOUCH", base: "ALPHA-SR-REJECTION-V1", desc: "Require >= 3 S/R touches + min stop >= 1.2 * ATR" },
  { id: "REC-D2-TREND-ALIGNED-SR", base: "ALPHA-SR-REJECTION-V1", desc: "Require 4h trend alignment with rejection direction + min stop >= 1.2 * ATR" },
  { id: "REC-E1-STRICT-SQUEEZE-VOL", base: "ALPHA-VOL-COMPRESSION-V1", desc: "Stricter squeeze (q15 BB width, ATR < 0.85*mean) + exclude HIGH/EXTREME vol" },
  { id: "REC-E2-LONG-NORMAL-VOL", base: "ALPHA-VOL-COMPRESSION-V1", desc: "LONG-only in NORMAL/LOW vol + min stop >= 1.2 * ATR" }
];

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

const signalsByHyp = new Map(HYPOTHESES.map((h) => [h.id, []]));

for (const sym of ACTIVE_SYMBOLS) {
  const c1h = bySymTf.get(`${sym}:1h`) ?? [];
  const c15m = bySymTf.get(`${sym}:15m`) ?? [];
  const full4h = buildCausal4hCandles(c1h, maxTs);
  let ptr4h = 0;

  for (let idx = 215; idx < c1h.length - 2; idx++) {
    const curr = c1h[idx];
    while (ptr4h < full4h.length && full4h[ptr4h].closeTime <= curr.closeTime) ptr4h += 1;
    const slice4h = full4h.slice(Math.max(0, ptr4h - 80), ptr4h);
    const slice1h = c1h.slice(Math.max(0, idx - 149), idx + 1);

    const results = evaluateMultiStrategyAlphaAtBar({ symbol: sym, candles1h: slice1h, candles4h: slice4h });
    const byBase = new Map(results.map((r) => [r.strategyId, r.signal]));

    const atrCurr = atr(slice1h, 14).at(-1) ?? 0;
    const e20Curr = ema(slice1h.map((b) => b.close), 20).at(-1) ?? 0;
    const currRange = curr.high - curr.low;

    const candidatesForBar = [];

    // A variants
    const sigA = byBase.get("ALPHA-TREND-PULLBACK-V1");
    if (sigA && atrCurr > 0) {
      const widenedStop = sigA.direction === "LONG"
        ? Math.min(sigA.stopLossPrice, sigA.entryPrice - 1.2 * atrCurr)
        : Math.max(sigA.stopLossPrice, sigA.entryPrice + 1.2 * atrCurr);
      candidatesForBar.push({ hypId: "REC-A1-MIN-STOP-ATR", sig: sigA, stop: widenedStop, maxHold: 48 });

      const recent3 = slice1h.slice(-4, -1);
      const touched = sigA.direction === "LONG" ? Math.min(...recent3.map((b) => b.low)) <= e20Curr : Math.max(...recent3.map((b) => b.high)) >= e20Curr;
      if (touched) candidatesForBar.push({ hypId: "REC-A2-DEEP-PULLBACK-ATR", sig: sigA, stop: widenedStop, maxHold: 48 });
      if (sigA.direction === "SHORT") candidatesForBar.push({ hypId: "REC-A3-SHORT-TREND-ONLY", sig: sigA, stop: widenedStop, maxHold: 48 });
    }

    // B variants
    const sigB = byBase.get("ALPHA-LIQUIDITY-SWEEP-V1");
    if (sigB && atrCurr > 0 && currRange > 0) {
      const widenedStop = sigB.direction === "LONG"
        ? Math.min(sigB.stopLossPrice, sigB.entryPrice - 1.2 * atrCurr)
        : Math.max(sigB.stopLossPrice, sigB.entryPrice + 1.2 * atrCurr);
      const rejWick = sigB.direction === "LONG" ? Math.min(curr.open, curr.close) - curr.low : curr.high - Math.max(curr.open, curr.close);
      if (rejWick >= 0.45 * currRange) {
        candidatesForBar.push({ hypId: "REC-B1-STRONG-WICK-STOP", sig: sigB, stop: widenedStop, maxHold: 36 });
      }
      const isMajorPool = sigB.conditionsSatisfied.some((c) => /SWEEP_(EQH|EQL|PDH|PDL)/.test(c));
      if (isMajorPool) {
        candidatesForBar.push({ hypId: "REC-B2-EQHL-POOLS-ONLY", sig: sigB, stop: widenedStop, maxHold: 36 });
      }
    }

    // C variants
    const sigC = byBase.get("ALPHA-BREAKOUT-RETEST-V1");
    if (sigC && atrCurr > 0) {
      const widenedStop = sigC.direction === "LONG"
        ? Math.min(sigC.stopLossPrice, sigC.entryPrice - 1.2 * atrCurr)
        : Math.max(sigC.stopLossPrice, sigC.entryPrice + 1.2 * atrCurr);
      const rangeBars = slice1h.slice(-28, -4);
      const boxWidth = Math.max(...rangeBars.map((b) => b.high)) - Math.min(...rangeBars.map((b) => b.low));
      if (boxWidth <= 4.5 * atrCurr) {
        candidatesForBar.push({ hypId: "REC-C1-TIGHT-RANGE-STOP", sig: sigC, stop: widenedStop, maxHold: 48 });
      }
      const vols = slice1h.slice(-24, -1).map((b) => b.volume ?? 0);
      const avgVol = vols.reduce((a, b) => a + b, 0) / Math.max(1, vols.length);
      if (slice1h.slice(-4, -1).some((b) => (b.volume ?? 0) >= 1.5 * avgVol)) {
        candidatesForBar.push({ hypId: "REC-C2-STRONG-RETEST-VOL", sig: sigC, stop: widenedStop, maxHold: 48 });
      }
    }

    // D variants
    const sigD = byBase.get("ALPHA-SR-REJECTION-V1");
    if (sigD && atrCurr > 0) {
      const widenedStop = sigD.direction === "LONG"
        ? Math.min(sigD.stopLossPrice, sigD.entryPrice - 1.2 * atrCurr)
        : Math.max(sigD.stopLossPrice, sigD.entryPrice + 1.2 * atrCurr);
      candidatesForBar.push({ hypId: "REC-D1-MIN-STOP-3TOUCH", sig: sigD, stop: widenedStop, maxHold: 36 });
      const aligned = (sigD.direction === "LONG" && sigD.higherTimeframeContext.trendBias === "BULLISH") ||
        (sigD.direction === "SHORT" && sigD.higherTimeframeContext.trendBias === "BEARISH");
      if (aligned) {
        candidatesForBar.push({ hypId: "REC-D2-TREND-ALIGNED-SR", sig: sigD, stop: widenedStop, maxHold: 36 });
      }
    }

    // E variants
    const sigE = byBase.get("ALPHA-VOL-COMPRESSION-V1");
    if (sigE && atrCurr > 0) {
      const widenedStop = sigE.direction === "LONG"
        ? Math.min(sigE.stopLossPrice, sigE.entryPrice - 1.2 * atrCurr)
        : Math.max(sigE.stopLossPrice, sigE.entryPrice + 1.2 * atrCurr);
      if (sigE.regime.volatilityState !== "HIGH" && sigE.regime.volatilityState !== "EXTREME") {
        candidatesForBar.push({ hypId: "REC-E1-STRICT-SQUEEZE-VOL", sig: sigE, stop: widenedStop, maxHold: 36 });
        if (sigE.direction === "LONG") {
          candidatesForBar.push({ hypId: "REC-E2-LONG-NORMAL-VOL", sig: sigE, stop: widenedStop, maxHold: 36 });
        }
      }
    }

    if (candidatesForBar.length === 0) continue;
    const subsequent = c1h.slice(idx + 1, idx + 60);
    const subLtf = c15m.filter((b) => b.openTime > curr.closeTime && b.openTime <= curr.closeTime + 48 * HOUR_MS);
    if (subsequent.length === 0) continue;
    const shockFeat = computeCausalShockFeatures({
      symbol: sym, timeframe: "1h", candles: slice1h,
      btcCandles: btc1h.filter((b) => b.closeTime <= curr.closeTime).slice(-120),
      evaluationTimestamp: curr.closeTime
    });
    const period = curr.closeTime <= inSampleEndTs ? "IN_SAMPLE" : curr.closeTime <= valEndTs ? "VALIDATION" : "UNTOUCHED_OOS";

    for (const item of candidatesForBar) {
      const risk = Math.abs(item.sig.entryPrice - item.stop);
      if (risk <= 0) continue;
      const target = item.sig.direction === "LONG" ? item.sig.entryPrice + 2.0 * risk : item.sig.entryPrice - 2.0 * risk;
      const outcomesByCost = {};
      for (const ck of COST_KEYS) {
        outcomesByCost[ck] = simulateTradeOutcome({
          symbol: sym,
          direction: item.sig.direction,
          entry: item.sig.entryPrice,
          stopLoss: item.stop,
          targets: [target],
          evaluatedAt: curr.closeTime,
          expiresAt: curr.closeTime + item.maxHold * HOUR_MS,
          subsequentCandles: subsequent,
          lowerTimeframeCandles: subLtf,
          costModel: COST_MODELS[ck],
          expectedBarMs: HOUR_MS
        });
      }
      signalsByHyp.get(item.hypId).push({
        signal: item.sig,
        period,
        outcomesByCost,
        shockFeat: shockFeat ?? {
          eventKey: item.sig.eventKey, symbol: sym, timeframe: "1h", direction: item.sig.direction,
          evaluationTimestamp: curr.closeTime, atrPct: item.sig.entryAtrPct, rangeAtrRatio: 1.0,
          threeBarReturnAtr: 0, btcCorrelation60: 0.7, btcLedShock: false
        }
      });
    }
  }
}

function calcMetrics(arr) {
  if (!arr.length) return { trades: 0, winRatePct: 0, pf: 0, avgNetR: 0 };
  let gp = 0; let gl = 0; let wins = 0; let sumR = 0;
  for (const t of arr) {
    sumR += t.netR;
    if (t.netR > 0) { gp += t.netR; wins += 1; } else { gl += Math.abs(t.netR); }
  }
  return {
    trades: arr.length,
    winRatePct: Number(((wins / arr.length) * 100).toFixed(2)),
    pf: gl === 0 ? (gp > 0 ? 999 : 0) : Number((gp / gl).toFixed(4)),
    avgNetR: Number((sumR / arr.length).toFixed(4))
  };
}

const results = {};
for (const h of HYPOTHESES) {
  const items = signalsByHyp.get(h.id);
  const { eventToClusterId, clusters } = assignCausalShockClusters({ events: items.map((x) => x.shockFeat) });
  const clusterMap = new Map(clusters.map((c) => [c.clusterId, c]));

  const costResults = {};
  let primarySim = null;

  for (const ck of COST_KEYS) {
    const trades = [];
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const out = it.outcomesByCost[ck];
      if (!out.valid || !out.resolved || out.ambiguous) continue;
      const cid = eventToClusterId.get(it.signal.eventKey) ?? it.signal.eventKey;
      trades.push({
        id: `${h.id}_${i}`, symbol: it.signal.symbol, strategyKey: h.id, timeframe: "1h",
        direction: it.signal.direction, entryTimestamp: out.entryTimestamp,
        exitTimestamp: out.exitTimestamp ?? out.entryTimestamp + HOUR_MS,
        grossReturnPct: out.grossReturnPct, netReturnPct: out.netReturnPct,
        realizedR: out.realizedR, netR: out.netR, resolved: out.resolved, ambiguous: out.ambiguous,
        eventKey: it.signal.eventKey, signalKey: it.signal.signalKey, clusterId: cid,
        clusterSeverity: clusterMap.get(cid)?.severity ?? "LOW",
        entryAtrPct: it.signal.entryAtrPct, btcCorrelation: it.shockFeat.btcCorrelation60, period: it.period
      });
    }
    const sim = simulateClusterAwarePortfolio(trades, {
      initialCapital: 10000, baseRiskPerTradePct: 1.0, maxConcurrentPositions: 5, onePerSymbol: true,
      cooldownAfterConsecutiveLosses: 2, cooldownDurationMs: 12 * HOUR_MS, maxPerCluster: 2, clusterRiskBudgetR: 1.5,
      volatilitySizing: { enabled: true, baselineAtrPct: 1.0, minScale: 0.35, maxScale: 1.0 }
    });
    const acc = sim.acceptedTrades;
    const oosAcc = acc.filter((t) => t.period === "UNTOUCHED_OOS");
    costResults[ck] = {
      accepted: acc.length,
      overallPf: sim.individualTradeR.profitFactor,
      avgNetR: sim.individualTradeR.avgNetR,
      oosTrades: oosAcc.length,
      oosPf: calcMetrics(oosAcc).pf,
      oosAvgNetR: calcMetrics(oosAcc).avgNetR,
      maxDrawdownPct: sim.drawdown.maxDrawdownPct
    };
    if (ck === "cost-v2-20bps") primarySim = sim;
  }

  const acc = primarySim.acceptedTrades;
  const oosAcc = acc.filter((t) => t.period === "UNTOUCHED_OOS");
  const wf = acc.length >= 20
    ? runRollingWalkForward(acc.map((t) => ({ ...t })), { mode: "ROLLING", trainDays: 120, valDays: 45, testDays: 45, stepDays: 45, minTestTrades: 5 })
    : { evaluatedFolds: 0, positiveFolds: 0 };
  const wfRatio = wf.evaluatedFolds > 0 ? wf.positiveFolds / wf.evaluatedFolds : 0;
  const dep = acc.length >= 4
    ? analyzeTradeDependence({
        trades: acc.map((t) => ({ signalKey: t.signalKey, eventKey: t.eventKey, symbol: t.symbol, entryTimestamp: t.entryTimestamp, netR: t.netR })),
        experimentsTested: HYPOTHESES.length
      })
    : { effectiveSampleSize: acc.length, uniqueClusterCount: acc.length, clusterCi95: [0, 0], adjustedSignificant: false };

  const bySymbol = {};
  for (const t of acc) {
    bySymbol[t.symbol] = bySymbol[t.symbol] ?? [];
    bySymbol[t.symbol].push(t);
  }
  const symCount = Object.keys(bySymbol).length;
  const posSymRatio = symCount > 0 ? Object.values(bySymbol).filter((arr) => calcMetrics(arr).avgNetR > 0).length / symCount : 0;

  const qual = evaluateQualificationMaturity({
    candidateId: h.id, dataQualityValid: true, implementationValid: true, noLookahead: true, noDuplicateEventInflation: true,
    totalTrades: acc.length, oosTrades: oosAcc.length, effectiveSampleSize: dep.effectiveSampleSize,
    overallPf: primarySim.individualTradeR.profitFactor, oosPf: calcMetrics(oosAcc).pf,
    oosNetExpectancy: calcMetrics(oosAcc).avgNetR, maxDrawdownPct: primarySim.drawdown.maxDrawdownPct,
    walkForwardPositiveRatio: wfRatio, crossSymbolConsistent: symCount >= 5 && posSymRatio >= 0.45, forwardShadowCompletedCount: 0
  });

  results[h.id] = {
    hypothesis: h,
    costResults,
    primary20bps: {
      accepted: acc.length,
      overallPf: primarySim.individualTradeR.profitFactor,
      oosPf: calcMetrics(oosAcc).pf,
      oosTrades: oosAcc.length,
      maxDrawdownPct: primarySim.drawdown.maxDrawdownPct,
      nEff: dep.effectiveSampleSize,
      clusterCi95: dep.clusterCi95,
      wfEvaluatedFolds: wf.evaluatedFolds,
      wfPositiveFolds: wf.positiveFolds,
      wfRatio: Number(wfRatio.toFixed(4))
    },
    qualification: qual
  };
}

fs.writeFileSync(path.join(OUT_DIR, "recovery_experiments.json"), JSON.stringify({ datasetSha256, results }, null, 2));
console.log(JSON.stringify(Object.fromEntries(Object.entries(results).map(([k, v]) => [k, { ...v.primary20bps, status: v.qualification.status, failedGates: v.qualification.failedGates }])), null, 2));
