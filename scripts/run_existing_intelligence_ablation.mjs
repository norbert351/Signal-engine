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
import {
  analyzeLiquidity,
  computeTrendDiagnostics,
  detectCandlestickPatterns
} from "../packages/core/dist/market-structure.js";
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
const COST_MODEL = COST_MODELS["cost-v2-20bps"];

const DEFAULT_PORTFOLIO_CFG = {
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

function mean(arr) {
  return arr.length ? Number((arr.reduce((a, b) => a + b, 0) / arr.length).toFixed(4)) : 0;
}

function calcMetrics(arr) {
  if (!arr.length) return { trades: 0, winRatePct: 0, pf: 0, avgNetR: 0, avgGrossR: 0 };
  let gp = 0;
  let gl = 0;
  let wins = 0;
  for (const t of arr) {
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
    pf: gl === 0 ? (gp > 0 ? 999 : 0) : Number((gp / gl).toFixed(4)),
    avgNetR: mean(arr.map((t) => t.netR)),
    avgGrossR: mean(arr.map((t) => t.realizedR))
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
const btcFull4h = buildCausalTimeframeCandles(btc1h, maxTs, FOUR_HOUR_MS, 4);
const btcFull1d = buildCausalTimeframeCandles(btc1h, maxTs, ONE_DAY_MS, 24);

const TARGET_HYPS = ["HTF-A2-TREND-PULLBACK-SHORT", "HTF-C1-TREND-ALIGNED-SR-REV"];
const rawItemsByHyp = {
  "HTF-A2-TREND-PULLBACK-SHORT": [],
  "HTF-C1-TREND-ALIGNED-SR-REV": []
};

for (const sym of ACTIVE_SYMBOLS) {
  const c1h = bySymTf.get(`${sym}:1h`) ?? [];
  const full4h = buildCausalTimeframeCandles(c1h, maxTs, FOUR_HOUR_MS, 4);
  const full1d = buildCausalTimeframeCandles(c1h, maxTs, ONE_DAY_MS, 24);
  let ptr1d = 0;
  let ptr1h = 0;
  let ptrBtc4h = 0;
  let ptrBtc1d = 0;

  for (let idx = 180; idx < full4h.length - 2; idx++) {
    const curr4h = full4h[idx];
    while (ptr1d < full1d.length && full1d[ptr1d].closeTime <= curr4h.closeTime) ptr1d += 1;
    while (ptr1h < c1h.length && c1h[ptr1h].openTime <= curr4h.closeTime) ptr1h += 1;
    while (ptrBtc4h < btcFull4h.length && btcFull4h[ptrBtc4h].closeTime <= curr4h.closeTime) ptrBtc4h += 1;
    while (ptrBtc1d < btcFull1d.length && btcFull1d[ptrBtc1d].closeTime <= curr4h.closeTime) ptrBtc1d += 1;

    const slice4h = full4h.slice(Math.max(0, idx - 119), idx + 1);
    const slice1d = full1d.slice(Math.max(0, ptr1d - 60), ptr1d);
    if (slice1d.length < 30) continue;

    const sigs = evaluateHtfHypothesesAt4hBar({ symbol: sym, candles4h: slice4h, candles1d: slice1d })
      .filter((s) => TARGET_HYPS.includes(s.hypothesisId));
    if (sigs.length === 0) continue;

    const subsequent1h = c1h.slice(ptr1h, ptr1h + 160);
    if (subsequent1h.length === 0) continue;

    const slice1h = c1h.slice(Math.max(0, ptr1h - 120), ptr1h);
    const btc4hSlice = buildCausalTimeframeCandles(btc1h, curr4h.closeTime, FOUR_HOUR_MS, 4).slice(-120);
    const btc1dSlice = btcFull1d.slice(Math.max(0, ptrBtc1d - 60), ptrBtc1d);

    const shockFeat = computeCausalShockFeatures({
      symbol: sym,
      timeframe: "4h",
      candles: slice4h,
      btcCandles: btc4hSlice,
      evaluationTimestamp: curr4h.closeTime
    });

    // Compute all existing intelligence layers causally at curr4h.closeTime
    const regime1d = detectMarketRegimeV2({
      instrument: sym,
      timeframe: "1d",
      candles: slice1d,
      evaluationTimestamp: curr4h.closeTime,
      minBars: 30
    });
    const btcRegime4h = detectMarketRegimeV2({
      instrument: "BTCUSDT",
      timeframe: "4h",
      candles: btc4hSlice,
      evaluationTimestamp: curr4h.closeTime
    });
    const struct4h = analyzeMarketStructure(slice4h, 2, 2);
    const struct1d = analyzeMarketStructure(slice1d, 2, 2);
    const trend4h = computeTrendDiagnostics(slice4h, 20, 50, 14);
    const trend1d = computeTrendDiagnostics(slice1d, 10, 25, 14);
    const liq4h = analyzeLiquidity(slice4h.slice(-80), 2, 2, 0.002, 30);
    const candles4hPat = detectCandlestickPatterns(slice4h, 14, 4);
    const mtf = analyzeMultiTimeframe({
      symbol: sym,
      snapshotTimestamp: curr4h.closeTime,
      candlesByTimeframe: { "1d": slice1d, "4h": slice4h, "1h": slice1h }
    });
    const xmkBtc = sym === "BTCUSDT"
      ? { pearsonCorrelation: 1, stability: "STABLE", relativeStrengthPct: 0 }
      : analyzePairRelationship({
          symbolA: sym,
          candlesA: slice4h,
          symbolB: "BTCUSDT",
          candlesB: btc4hSlice,
          timeframe: "4h",
          windowBars: 60,
          minSampleSize: 20
        });

    const currIdx4h = slice4h.length - 1;
    const recentSweeps = liq4h.sweeps.filter((sw) => sw.sweepIndex >= slice4h.slice(-80).length - 4);
    const currBarPats = candles4hPat.filter((p) => p.index === currIdx4h).map((p) => p.pattern);
    const recent2BarPats = candles4hPat.filter((p) => p.index >= currIdx4h - 1).map((p) => p.pattern);
    const recentStructEvents4h = struct4h.events.filter((e) => e.index >= currIdx4h - 5).map((e) => e.type);
    const barRange = curr4h.high - curr4h.low;
    const barBody = Math.abs(curr4h.close - curr4h.open);
    const upperWick = curr4h.high - Math.max(curr4h.open, curr4h.close);
    const lowerWick = Math.min(curr4h.open, curr4h.close) - curr4h.low;
    const bodyRatio = barRange > 0 ? barBody / barRange : 0;
    const upperWickRatio = barRange > 0 ? upperWick / barRange : 0;
    const lowerWickRatio = barRange > 0 ? lowerWick / barRange : 0;

    const period = curr4h.closeTime <= inSampleEndTs ? "IN_SAMPLE" : curr4h.closeTime <= valEndTs ? "VALIDATION" : "UNTOUCHED_OOS";

    for (const s of sigs) {
      const spec = HTF_HYPOTHESIS_SPECS[s.hypothesisId];
      const outcome = simulateTradeOutcome({
        symbol: sym,
        direction: s.direction,
        entry: s.entryPrice,
        stopLoss: s.stopLossPrice,
        targets: s.targets,
        evaluatedAt: curr4h.closeTime,
        expiresAt: curr4h.closeTime + spec.maxHoldHours * HOUR_MS,
        subsequentCandles: subsequent1h,
        costModel: COST_MODEL,
        expectedBarMs: HOUR_MS
      });

      const stopDistPct = (Math.abs(s.entryPrice - s.stopLossPrice) / s.entryPrice) * 100;
      rawItemsByHyp[s.hypothesisId].push({
        signal: s,
        period,
        outcome,
        shockFeat: shockFeat ?? {
          eventKey: s.eventKey,
          symbol: sym,
          timeframe: "4h",
          direction: s.direction,
          evaluationTimestamp: curr4h.closeTime,
          atrPct: s.entryAtrPct,
          rangeAtrRatio: 1.0,
          threeBarReturnAtr: 0,
          btcCorrelation60: 0.7,
          btcLedShock: false
        },
        intel: {
          regime4h: s.regime,
          regime1d,
          btcRegime4h,
          struct4hTrend: struct4h.trend,
          struct1dTrend: struct1d.trend,
          recentStructEvents4h,
          trend4h,
          trend1d,
          recentSweeps,
          currBarPats,
          recent2BarPats,
          mtfAlignment: mtf.structuralAlignment,
          mtfHigherBias: mtf.higherTimeframeBias,
          xmkCorr: xmkBtc.pearsonCorrelation,
          xmkRelStrengthPct: xmkBtc.relativeStrengthPct,
          xmkStability: xmkBtc.stability,
          stopDistPct,
          bodyRatio,
          upperWickRatio,
          lowerWickRatio
        }
      });
    }
  }
}

function evaluateSubset(hypId, items, portfolioCfg = DEFAULT_PORTFOLIO_CFG, label = "experiment") {
  if (items.length === 0) {
    return { label, rawSignals: 0, accepted: 0, oosTrades: 0, pf: 0, oosPf: 0, avgNetR: 0, avgGrossR: 0, maxDrawdownPct: 0, wfRatio: 0, nEff: 0, ci95: [0, 0] };
  }
  const { eventToClusterId, clusters } = assignCausalShockClusters({ events: items.map((x) => x.shockFeat) });
  const clusterMap = new Map(clusters.map((c) => [c.clusterId, c]));
  const trades = [];
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    if (!it.outcome.valid || !it.outcome.resolved || it.outcome.ambiguous) continue;
    const cid = eventToClusterId.get(it.signal.eventKey) ?? it.signal.eventKey;
    trades.push({
      id: `${hypId}_${label}_${i}`,
      symbol: it.signal.symbol,
      strategyKey: hypId,
      timeframe: "4h",
      direction: it.signal.direction,
      entryTimestamp: it.outcome.entryTimestamp,
      exitTimestamp: it.outcome.exitTimestamp ?? it.outcome.entryTimestamp + 4 * HOUR_MS,
      grossReturnPct: it.outcome.grossReturnPct,
      netReturnPct: it.outcome.netReturnPct,
      realizedR: it.outcome.realizedR,
      netR: it.outcome.netR,
      resolved: it.outcome.resolved,
      ambiguous: it.outcome.ambiguous,
      holdingHours: it.outcome.holdingHours ?? 0,
      eventKey: it.signal.eventKey,
      signalKey: it.signal.signalKey,
      clusterId: cid,
      clusterSeverity: clusterMap.get(cid)?.severity ?? "LOW",
      entryAtrPct: it.signal.entryAtrPct,
      btcCorrelation: it.shockFeat.btcCorrelation60,
      btcLed: it.shockFeat.btcLedShock,
      period: it.period,
      maeR: it.outcome.maeR,
      mfeR: it.outcome.mfeR,
      intel: it.intel,
      signal: it.signal
    });
  }

  const sim = simulateClusterAwarePortfolio(trades, portfolioCfg);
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
    : { effectiveSampleSize: acc.length, uniqueClusterCount: acc.length, clusterCi95: [0, 0] };

  const bySymbol = {};
  for (const t of acc) {
    bySymbol[t.symbol] = bySymbol[t.symbol] ?? [];
    bySymbol[t.symbol].push(t);
  }
  const symCount = Object.keys(bySymbol).length;
  const posSymRatio = symCount > 0 ? Object.values(bySymbol).filter((arr) => calcMetrics(arr).avgNetR > 0).length / symCount : 0;
  const oosM = calcMetrics(oosAcc);

  const qual = evaluateQualificationMaturity({
    candidateId: `${hypId}:${label}`,
    dataQualityValid: true,
    implementationValid: true,
    noLookahead: true,
    noDuplicateEventInflation: true,
    totalTrades: acc.length,
    oosTrades: oosAcc.length,
    effectiveSampleSize: dep.effectiveSampleSize,
    overallPf: sim.individualTradeR.profitFactor,
    oosPf: oosM.pf,
    oosNetExpectancy: oosM.avgNetR,
    maxDrawdownPct: sim.drawdown.maxDrawdownPct,
    walkForwardPositiveRatio: wfRatio,
    crossSymbolConsistent: symCount >= 5 && posSymRatio >= 0.45,
    forwardShadowCompletedCount: 0
  });

  return {
    label,
    rawSignals: items.length,
    accepted: acc.length,
    rejectedByPortfolio: sim.rejectedSignals,
    winRatePct: sim.individualTradeR.winRatePct,
    avgGrossR: mean(acc.map((t) => t.realizedR)),
    avgNetR: sim.individualTradeR.avgNetR,
    pf: sim.individualTradeR.profitFactor,
    oosTrades: oosAcc.length,
    oosWinRatePct: oosM.winRatePct,
    oosPf: oosM.pf,
    oosAvgNetR: oosM.avgNetR,
    compoundedReturnPct: sim.sizedPortfolio.compoundedReturnPct,
    maxDrawdownPct: sim.drawdown.maxDrawdownPct,
    longestLosingStreak: sim.drawdown.longestLosingStreak,
    wfFolds: `${wf.positiveFolds}/${wf.evaluatedFolds}`,
    wfRatio,
    medianWfPf: wf.medianTestPf,
    nEff: dep.effectiveSampleSize,
    ci95: dep.clusterCi95,
    symCount,
    posSymRatio: Number(posSymRatio.toFixed(4)),
    qualStatus: qual.status,
    failedGates: qual.failedGates,
    sim
  };
}

// 1. HTF-A2 Loss Attribution on the 433 accepted baseline trades
const a2Base = evaluateSubset("HTF-A2-TREND-PULLBACK-SHORT", rawItemsByHyp["HTF-A2-TREND-PULLBACK-SHORT"], DEFAULT_PORTFOLIO_CFG, "A_BASELINE");
const a2Acc = a2Base.sim.acceptedTrades;

const a2LossAttribution = {
  baselineCheck: {
    accepted: a2Base.accepted,
    oosTrades: a2Base.oosTrades,
    avgGrossR: a2Base.avgGrossR,
    avgNetR: a2Base.avgNetR,
    pf: a2Base.pf,
    oosPf: a2Base.oosPf,
    maxDrawdownPct: a2Base.maxDrawdownPct,
    wfFolds: a2Base.wfFolds
  },
  byPeriod: groupMetrics(a2Acc, (t) => t.period),
  bySymbol: groupMetrics(a2Acc, (t) => t.symbol),
  byRegime4hTrend: groupMetrics(a2Acc, (t) => t.intel.regime4h.trendState),
  byRegime4hVolatility: groupMetrics(a2Acc, (t) => t.intel.regime4h.volatilityState),
  byRegime4hStructure: groupMetrics(a2Acc, (t) => t.intel.regime4h.structureState),
  byRegime4hParticipation: groupMetrics(a2Acc, (t) => t.intel.regime4h.participationState),
  byRegime1dTrend: groupMetrics(a2Acc, (t) => t.intel.regime1d.trendState),
  byRegime1dVolatility: groupMetrics(a2Acc, (t) => t.intel.regime1d.volatilityState),
  byBtcLed: groupMetrics(a2Acc, (t) => (t.btcLed ? "BTC_LED" : "NON_BTC_ALT")),
  byBtcRegime4hTrend: groupMetrics(a2Acc, (t) => t.intel.btcRegime4h.trendState),
  byClusterSeverity: groupMetrics(a2Acc, (t) => t.clusterSeverity),
  byStruct4hTrend: groupMetrics(a2Acc, (t) => t.intel.struct4hTrend),
  byStruct1dTrend: groupMetrics(a2Acc, (t) => t.intel.struct1dTrend),
  byRecentChoch4h: groupMetrics(a2Acc, (t) => (t.intel.recentStructEvents4h.some((e) => e === "CHOCH_UP") ? "RECENT_CHOCH_UP" : "NO_CHOCH_UP")),
  byMtfAlignment: groupMetrics(a2Acc, (t) => t.intel.mtfAlignment),
  byMtfHigherBias: groupMetrics(a2Acc, (t) => t.intel.mtfHigherBias),
  byBearishCandlePat: groupMetrics(a2Acc, (t) => (t.intel.currBarPats.some((p) => p.startsWith("BEARISH_")) ? "HAS_BEARISH_PAT" : "NO_BEARISH_PAT")),
  byLiquiditySweep: groupMetrics(a2Acc, (t) => {
    const sw = t.intel.recentSweeps.find((s) => s.side === "buyside" && s.outcome === "REJECTION");
    return sw ? "RECENT_BUYSIDE_REJECTION_SWEEP" : "NO_BUYSIDE_SWEEP";
  }),
  byXmkCorrBucket: groupMetrics(a2Acc, (t) => {
    const c = t.intel.xmkCorr;
    if (c == null) return "UNKNOWN";
    if (c >= 0.8) return "HIGH_CORR_>=0.8";
    if (c >= 0.5) return "MOD_CORR_0.5_0.8";
    return "LOW_CORR_<0.5";
  }),
  byStopDistBucket: groupMetrics(a2Acc, (t) => {
    const s = t.intel.stopDistPct;
    if (s < 1.5) return "<1.5%";
    if (s < 3.0) return "1.5%-3.0%";
    if (s < 5.0) return "3.0%-5.0%";
    return ">=5.0%";
  }),
  byBodyRatioBucket: groupMetrics(a2Acc, (t) => (t.intel.bodyRatio >= 0.5 ? "STRONG_BODY_>=0.5" : "WEAK_BODY_<0.5")),
  byPullbackDepth: groupMetrics(a2Acc, (t) => (t.intel.trend4h.priceDistanceEmaFastAtr <= -0.5 ? "EXTENDED_BELOW_EMA20" : "NEAR_EMA20")),
  byAdxBucket: groupMetrics(a2Acc, (t) => {
    const a = t.intel.regime4h.indicators.adx14 ?? 0;
    if (a < 20) return "ADX_<20";
    if (a < 30) return "ADX_20_30";
    return "ADX_>=30";
  })
};

// 2. Controlled Ablation Experiments (A through I) on HTF-A2
function runAblations(hypId, items) {
  const isShortOnly = hypId === "HTF-A2-TREND-PULLBACK-SHORT";
  const experiments = {
    "A_BASELINE": () => true,
    "B_MARKET_STRUCTURE": (it) => {
      const dir = it.signal.direction;
      if (dir === "SHORT") {
        return it.intel.struct4hTrend !== "up" && !it.intel.recentStructEvents4h.some((e) => e === "CHOCH_UP");
      }
      return it.intel.struct4hTrend !== "down" && !it.intel.recentStructEvents4h.some((e) => e === "CHOCH_DOWN");
    },
    "C_REGIME_V2": (it) => {
      const r = it.intel.regime4h;
      const dir = it.signal.direction;
      if (r.volatilityState === "EXTREME") return false;
      if (dir === "SHORT") return r.trendState === "STRONG_DOWNTREND" || r.trendState === "WEAK_DOWNTREND";
      return r.trendState === "STRONG_UPTREND" || r.trendState === "WEAK_UPTREND";
    },
    "D_LIQUIDITY": (it) => {
      const dir = it.signal.direction;
      if (dir === "SHORT") {
        // Require either a recent buyside rejection sweep OR absence of opposing sellside rejection sweep
        return !it.intel.recentSweeps.some((s) => s.side === "sellside" && s.outcome === "REJECTION");
      }
      return !it.intel.recentSweeps.some((s) => s.side === "buyside" && s.outcome === "REJECTION");
    },
    "D2_LIQUIDITY_STRICT_SWEEP": (it) => {
      const dir = it.signal.direction;
      if (dir === "SHORT") return it.intel.recentSweeps.some((s) => s.side === "buyside" && s.outcome === "REJECTION");
      return it.intel.recentSweeps.some((s) => s.side === "sellside" && s.outcome === "REJECTION");
    },
    "E_CANDLESTICK": (it) => {
      const dir = it.signal.direction;
      if (dir === "SHORT") {
        return it.intel.currBarPats.some((p) => p.startsWith("BEARISH_")) || it.intel.bodyRatio >= 0.5;
      }
      return it.intel.currBarPats.some((p) => p.startsWith("BULLISH_")) || it.intel.bodyRatio >= 0.5;
    },
    "F_MTF_ALIGNMENT": (it) => {
      const dir = it.signal.direction;
      const expectedBias = dir === "LONG" ? "BULLISH" : "BEARISH";
      return (
        it.intel.mtfHigherBias === expectedBias &&
        it.intel.mtfAlignment !== "CONFLICTING_STRUCTURE" &&
        it.intel.mtfAlignment !== "COUNTERTREND_MOVEMENT" &&
        it.intel.regime1d.trendState !== "RANGING"
      );
    },
    "G_CROSS_MARKET_BTC": (it) => {
      const dir = it.signal.direction;
      const btcTrend = it.intel.btcRegime4h.trendState;
      if (dir === "SHORT") {
        return !it.shockFeat.btcLedShock && btcTrend !== "STRONG_UPTREND";
      }
      return !it.shockFeat.btcLedShock && btcTrend !== "STRONG_DOWNTREND";
    },
    "H_PDF_KNOWLEDGE_SL_AND_CONFLUENCE": (it) => {
      // EMPEROR-SL-INVALIDATION-01 (stop <= 5% & non-extreme volatility) + CTB-CONFLUENCE-PATTERN-01 (body >= 0.45 or candle pattern)
      const dir = it.signal.direction;
      const hasPat = it.intel.currBarPats.some((p) => p.startsWith(dir === "SHORT" ? "BEARISH_" : "BULLISH_"));
      return it.intel.stopDistPct <= 5.0 && (hasPat || it.intel.bodyRatio >= 0.45);
    },
    "I_COMBINED_REGIME_MTF_XMK": (it) => {
      const r = it.intel.regime4h;
      const dir = it.signal.direction;
      const btcTrend = it.intel.btcRegime4h.trendState;
      const trendOk = dir === "SHORT"
        ? (r.trendState === "STRONG_DOWNTREND" || r.trendState === "WEAK_DOWNTREND") && btcTrend !== "STRONG_UPTREND"
        : (r.trendState === "STRONG_UPTREND" || r.trendState === "WEAK_UPTREND") && btcTrend !== "STRONG_DOWNTREND";
      return trendOk && r.volatilityState !== "EXTREME" && it.intel.stopDistPct <= 5.0;
    }
  };

  const results = {};
  for (const [name, pred] of Object.entries(experiments)) {
    const filtered = items.filter(pred);
    const res = evaluateSubset(hypId, filtered, DEFAULT_PORTFOLIO_CFG, name);
    delete res.sim;
    results[name] = res;
  }
  return results;
}

const a2Ablations = runAblations("HTF-A2-TREND-PULLBACK-SHORT", rawItemsByHyp["HTF-A2-TREND-PULLBACK-SHORT"]);
const c1Ablations = runAblations("HTF-C1-TREND-ALIGNED-SR-REV", rawItemsByHyp["HTF-C1-TREND-ALIGNED-SR-REV"]);

// 3. Risk & Portfolio Management comparison on identical HTF-A2 baseline signals
const riskVariants = {
  "R0_BASELINE_VOL_CLUSTER": DEFAULT_PORTFOLIO_CFG,
  "R1_FIXED_1PCT_NO_CLUSTER": {
    initialCapital: 10000, baseRiskPerTradePct: 1.0, maxConcurrentPositions: 5, onePerSymbol: true,
    cooldownAfterConsecutiveLosses: null, maxPerCluster: null, clusterRiskBudgetR: null,
    volatilitySizing: { enabled: false, baselineAtrPct: 2.0, minScale: 1.0, maxScale: 1.0 }
  },
  "R2_FIXED_0.5PCT_VOL_CLUSTER": {
    ...DEFAULT_PORTFOLIO_CFG,
    baseRiskPerTradePct: 0.5
  },
  "R3_ATR_SCALED_0.75PCT": {
    ...DEFAULT_PORTFOLIO_CFG,
    baseRiskPerTradePct: 0.75,
    volatilitySizing: { enabled: true, baselineAtrPct: 1.5, minScale: 0.25, maxScale: 1.0 }
  },
  "R4_STRICT_CLUSTER_1PER_1R_MAX3": {
    ...DEFAULT_PORTFOLIO_CFG,
    maxConcurrentPositions: 3,
    maxPerCluster: 1,
    clusterRiskBudgetR: 1.0
  },
  "R5_STRICT_CLUSTER_0.5PCT_MAX3": {
    ...DEFAULT_PORTFOLIO_CFG,
    baseRiskPerTradePct: 0.5,
    maxConcurrentPositions: 3,
    maxPerCluster: 1,
    clusterRiskBudgetR: 0.75
  },
  "R6_CORR_CAP_0.7_COOLDOWN1": {
    ...DEFAULT_PORTFOLIO_CFG,
    cooldownAfterConsecutiveLosses: 1,
    cooldownDurationMs: 48 * HOUR_MS,
    correlationExposure: { enabled: true, minCorrThreshold: 0.7 }
  }
};

const a2RiskComparison = {};
for (const [name, cfg] of Object.entries(riskVariants)) {
  const res = evaluateSubset("HTF-A2-TREND-PULLBACK-SHORT", rawItemsByHyp["HTF-A2-TREND-PULLBACK-SHORT"], cfg, name);
  delete res.sim;
  a2RiskComparison[name] = res;
}

const output = {
  datasetSha256,
  a2LossAttribution,
  a2Ablations,
  c1Ablations,
  a2RiskComparison
};

fs.writeFileSync(path.join(OUT_DIR, "stage_a_ablation_and_attribution.json"), JSON.stringify(output, null, 2));
console.log("=== HTF-A2 BASELINE CHECK ===");
console.log(JSON.stringify(a2LossAttribution.baselineCheck, null, 2));
console.log("=== HTF-A2 ABLATIONS ===");
for (const [k, v] of Object.entries(a2Ablations)) {
  console.log(`${k.padEnd(34)} | raw=${String(v.rawSignals).padStart(4)} acc=${String(v.accepted).padStart(3)} | PF=${v.pf.toFixed(4)} OOS_PF=${v.oosPf.toFixed(4)} (${v.oosTrades}) | NetR=${v.avgNetR.toFixed(4)} | DD=${v.maxDrawdownPct.toFixed(2)}% | WF=${v.wfFolds}`);
}
console.log("=== HTF-C1 ABLATIONS ===");
for (const [k, v] of Object.entries(c1Ablations)) {
  console.log(`${k.padEnd(34)} | raw=${String(v.rawSignals).padStart(4)} acc=${String(v.accepted).padStart(3)} | PF=${v.pf.toFixed(4)} OOS_PF=${v.oosPf.toFixed(4)} (${v.oosTrades}) | NetR=${v.avgNetR.toFixed(4)} | DD=${v.maxDrawdownPct.toFixed(2)}% | WF=${v.wfFolds}`);
}
console.log("=== HTF-A2 RISK COMPARISON ===");
for (const [k, v] of Object.entries(a2RiskComparison)) {
  console.log(`${k.padEnd(34)} | acc=${String(v.accepted).padStart(3)} | PF=${v.pf.toFixed(4)} OOS_PF=${v.oosPf.toFixed(4)} | Ret=${v.compoundedReturnPct.toFixed(2)}% | DD=${v.maxDrawdownPct.toFixed(2)}% | WF=${v.wfFolds}`);
}
