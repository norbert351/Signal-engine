#!/usr/bin/env node
/**
 * Stages 4-8: Complete Six-Strategy Performance Engine, Cost Sensitivity (10/20/30 bps),
 * AMBIGUOUS_INTRABAR Separation, LTF Resolution, Walk-Forward (4 folds), OOS (30%),
 * Bootstrap 95% CIs, Controlled Ablation (A-I), and Research Qualification Matrix.
 */
import fs from "node:fs";
import crypto from "node:crypto";
import path from "node:path";

import {
  DEFAULT_PROMOTION_THRESHOLDS,
  analyzeMarketStructure,
  analyzeMultiTimeframe,
  assessSignalRisk,
  buildMarketIntelligenceSnapshot,
  detectMarketRegime,
  evaluateShadowLifecycle,
  evaluateStrategy,
  STRATEGY_DEFINITIONS
} from "../packages/core/dist/index.js";

const DATASET_PATH =
  process.argv[2] ??
  "/home/deploy/.gemini/antigravity-cli/brain/b1fdd4ea-f228-4956-95ff-dd558c6baf2b/scratch/full_crypto_19_dataset.json";
const OUTPUT_PATH =
  process.argv[3] ??
  "/home/deploy/.gemini/antigravity-cli/brain/6c371786-01c5-4721-8577-077e73f7c762/scratch/strategy_qualification_results.json";

const rawBuf = fs.readFileSync(DATASET_PATH);
const datasetSha256 = crypto.createHash("sha256").update(rawBuf).digest("hex");
const rows = JSON.parse(rawBuf.toString("utf8"));

const byPair = new Map();
const symbolsSet = new Set();
for (const r of rows) {
  symbolsSet.add(r.symbol);
  const k = `${r.symbol}|${r.timeframe}`;
  if (!byPair.has(k)) byPair.set(k, []);
  byPair.get(k).push({
    openTime: Number(r.open_ms),
    closeTime: Number(r.close_ms),
    open: Number(r.open),
    high: Number(r.high),
    low: Number(r.low),
    close: Number(r.close),
    volume: Number(r.volume ?? 0),
    complete: true
  });
}
for (const arr of byPair.values()) arr.sort((a, b) => a.openTime - b.openTime);
const symbols = [...symbolsSet].sort();

function deterministicBootstrapCI(values, iterations = 1000) {
  if (values.length < 5) return { low: null, high: null };
  let seed = 42;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const means = [];
  for (let b = 0; b < iterations; b++) {
    let sum = 0;
    for (let i = 0; i < values.length; i++) {
      sum += values[Math.floor(rand() * values.length)];
    }
    means.push(sum / values.length);
  }
  means.sort((a, b) => a - b);
  return {
    low: Number(means[Math.floor(iterations * 0.025)].toFixed(5)),
    high: Number(means[Math.floor(iterations * 0.975)].toFixed(5))
  };
}

function summarize(trades, costBps = 10, maxConcurrent = Infinity) {
  const resolved = trades.filter((t) => t.resolved && !t.ambiguous);
  const ambiguousCount = trades.filter((t) => t.ambiguous).length;
  const openCount = trades.filter((t) => !t.resolved && !t.ambiguous).length;
  const ordered = [...resolved].sort((a, b) => a.entryTime - b.entryTime);

  const accepted = [];
  const activeExits = [];
  for (const t of ordered) {
    while (activeExits.length && activeExits[0] <= t.entryTime) activeExits.shift();
    if (activeExits.length >= maxConcurrent) continue;
    accepted.push(t);
    activeExits.push(t.exitTime ?? t.entryTime);
    activeExits.sort((a, b) => a - b);
  }

  const n = accepted.length;
  if (n === 0) {
    return {
      totalDetected: trades.length,
      completedTrades: 0,
      ambiguousCount,
      openCount,
      winRate: 0,
      unsizedNetExpectancyPct: 0,
      avgNetR: 0,
      medianNetR: 0,
      profitFactor: 0,
      maxDrawdownPct: 0,
      maxConsecLosses: 0,
      avgHoldHours: 0,
      avgMaePct: 0,
      avgMfePct: 0,
      ci95NetR: { low: null, high: null }
    };
  }

  const extraCostPct = (costBps - 10) / 100;
  let wins = 0;
  let grossWin = 0;
  let grossLoss = 0;
  let netPctSum = 0;
  let eq = 1.0;
  let peak = 1.0;
  let maxDd = 0;
  let curStreak = 0;
  let maxStreak = 0;
  let holdSum = 0;
  let maeSum = 0;
  let mfeSum = 0;
  const rVals = [];

  for (const t of accepted) {
    const netPct = t.netReturnPct - extraCostPct;
    const stopPct = Math.max(0.2, t.stopDistPct);
    const netR = netPct / stopPct;
    const portRet = 0.01 * netR;
    rVals.push(netR);
    netPctSum += netPct;
    if (netPct > 0) {
      wins += 1;
      grossWin += portRet;
      curStreak = 0;
    } else {
      grossLoss += Math.abs(portRet);
      curStreak += 1;
      if (curStreak > maxStreak) maxStreak = curStreak;
    }
    eq *= 1 + portRet;
    if (eq > peak) peak = eq;
    const dd = peak > 0 ? ((peak - eq) / peak) * 100 : 0;
    if (dd > maxDd) maxDd = dd;
    holdSum += t.holdingHours;
    maeSum += t.maePct;
    mfeSum += t.mfePct;
  }

  const sortedR = [...rVals].sort((a, b) => a - b);
  const medianNetR =
    sortedR.length % 2 === 1
      ? sortedR[(sortedR.length - 1) / 2]
      : (sortedR[sortedR.length / 2 - 1] + sortedR[sortedR.length / 2]) / 2;

  return {
    totalDetected: trades.length,
    completedTrades: n,
    ambiguousCount,
    openCount,
    winRate: Number((wins / n).toFixed(4)),
    unsizedNetExpectancyPct: Number((netPctSum / n).toFixed(4)),
    avgNetR: Number((rVals.reduce((s, v) => s + v, 0) / n).toFixed(4)),
    medianNetR: Number(medianNetR.toFixed(4)),
    profitFactor: grossLoss > 0 ? Number((grossWin / grossLoss).toFixed(4)) : grossWin > 0 ? 99 : 0,
    maxDrawdownPct: Number(maxDd.toFixed(2)),
    maxConsecLosses: maxStreak,
    avgHoldHours: Number((holdSum / n).toFixed(2)),
    avgMaePct: Number((maeSum / n).toFixed(4)),
    avgMfePct: Number((mfeSum / n).toFixed(4)),
    ci95NetR: deterministicBootstrapCI(rVals)
  };
}

const stratKeys = Object.keys(STRATEGY_DEFINITIONS);
const allTradesByStrategy = Object.fromEntries(stratKeys.map((k) => [k, []]));
const btcH4 = byPair.get("BTCUSDT|4h") ?? [];

const TF_PLANS = [
  { tf: "1h", trendTf: "4h", ltf: "15m", expiryMs: 48 * 3_600_000, subBars: 49 },
  { tf: "4h", trendTf: "1d", ltf: "1h", expiryMs: 96 * 3_600_000, subBars: 25 }
];

for (const sym of symbols) {
  const m15 = byPair.get(`${sym}|15m`) ?? [];
  const h1 = byPair.get(`${sym}|1h`) ?? [];
  const h4 = byPair.get(`${sym}|4h`) ?? [];
  const d1 = byPair.get(`${sym}|1d`) ?? [];

  for (const plan of TF_PLANS) {
    const entrySeries = plan.tf === "1h" ? h1 : h4;
    const trendSeries = plan.trendTf === "4h" ? h4 : d1;
    const ltfSeries = plan.ltf === "15m" ? m15 : h1;
    if (entrySeries.length < 160 || trendSeries.length < 60) continue;
    const splitIdx = Math.floor(entrySeries.length * 0.7);
    const splitCut = entrySeries[splitIdx].closeTime;

    for (let i = 100; i < entrySeries.length - plan.subBars; i++) {
      const entryWin = entrySeries.slice(Math.max(0, i - 199), i + 1);
      const sigTime = entryWin.at(-1).closeTime;
      const trendWin = trendSeries.filter((b) => b.closeTime <= sigTime).slice(-120);
      if (trendWin.length < 52) continue;

      let cachedRegime = null;
      let cachedMtf = null;
      let cachedStruct = null;
      let cachedBtcRegime = null;

      for (const stratKey of stratKeys) {
        const res = evaluateStrategy(stratKey, { symbol: sym, timeframe: plan.tf, entryCandles: entryWin, trendCandles: trendWin });
        if (!res) continue;

        const riskCheck = assessSignalRisk({
          direction: res.direction,
          entry: res.candidate.entry,
          stopLoss: res.candidate.stopLoss,
          targets: res.candidate.targets,
          policy: { minimumRewardRisk: 1.5, maximumStopDistancePct: 5, maxTargets: 2 },
          dataQualityState: "HEALTHY"
        });
        if (!riskCheck.valid) continue;

        if (!cachedRegime) cachedRegime = detectMarketRegime(entryWin.slice(-100));
        if (!cachedMtf) {
          cachedMtf = analyzeMultiTimeframe({
            symbol: sym,
            snapshotTimestamp: sigTime,
            candlesByTimeframe: { "1d": d1, "4h": h4, "1h": h1 }
          });
        }
        if (!cachedStruct) cachedStruct = analyzeMarketStructure(entryWin.slice(-80), 2, 2);
        if (!cachedBtcRegime) {
          const btcSlice = btcH4.filter((b) => b.closeTime <= sigTime).slice(-100);
          cachedBtcRegime = detectMarketRegime(btcSlice);
        }

        const subCandles = entrySeries.slice(i + 1, i + 1 + plan.subBars);
        const ltfSub = ltfSeries.filter((b) => b.openTime > sigTime && b.closeTime <= sigTime + plan.expiryMs);
        const outcome = evaluateShadowLifecycle({
          direction: res.direction,
          entry: res.candidate.entry,
          stopLoss: res.candidate.stopLoss,
          targets: res.candidate.targets,
          evaluatedAt: sigTime,
          expiresAt: sigTime + plan.expiryMs,
          subsequentCandles: subCandles,
          lowerTimeframeCandles: ltfSub,
          roundTripCostBps: 10,
          tp1AllocationPct: 50
        });

        const dirBias = res.direction === "LONG" ? "BULLISH" : "BEARISH";
        allTradesByStrategy[stratKey].push({
          symbol: sym,
          timeframe: plan.tf,
          direction: res.direction,
          entryTime: sigTime,
          exitTime: outcome.exitTime ?? sigTime,
          isOos: sigTime >= splitCut,
          fold: Math.min(3, Math.floor(((i - 100) / Math.max(1, entrySeries.length - 100 - plan.subBars)) * 4)),
          stopDistPct: riskCheck.stopDistancePct,
          resolved: outcome.resolved,
          ambiguous: outcome.ambiguous,
          status: outcome.status,
          netReturnPct: outcome.netReturnPct ?? 0,
          holdingHours: outcome.holdingHours,
          maePct: outcome.maePct,
          mfePct: outcome.mfePct,
          regime: cachedRegime.regime,
          regimeOk: cachedRegime.directionalBias === dirBias || (stratKey === "support-resistance-rejection" && cachedRegime.regime === "RANGING"),
          mtfOk: cachedMtf.structuralAlignment === "STRONG_ALIGNMENT" || cachedMtf.structuralAlignment === "PARTIAL_ALIGNMENT",
          structOk: cachedStruct.trend === (res.direction === "LONG" ? "up" : "down"),
          volOk: cachedRegime.volatilityState !== "CONTRACTION",
          xmkOk: cachedBtcRegime.directionalBias === "NEUTRAL" || cachedBtcRegime.directionalBias === dirBias
        });
      }
    }
  }
}

const strategyReports = {};
const th = DEFAULT_PROMOTION_THRESHOLDS;

for (const stratKey of stratKeys) {
  const trades = allTradesByStrategy[stratKey];
  const base10 = summarize(trades, 10, Infinity);
  const capped3 = summarize(trades, 10, 3);
  const cost20 = summarize(trades, 20, Infinity);
  const cost30 = summarize(trades, 30, Infinity);
  const oos = summarize(trades.filter((t) => t.isOos), 10, Infinity);
  const longStats = summarize(trades.filter((t) => t.direction === "LONG"), 10, Infinity);
  const shortStats = summarize(trades.filter((t) => t.direction === "SHORT"), 10, Infinity);
  const tf1h = summarize(trades.filter((t) => t.timeframe === "1h"), 10, Infinity);
  const tf4h = summarize(trades.filter((t) => t.timeframe === "4h"), 10, Infinity);
  const folds = [0, 1, 2, 3].map((f) => summarize(trades.filter((t) => t.fold === f), 10, Infinity));
  const wfPass = folds.filter((f) => f.completedTrades > 0 && f.avgNetR > 0).length;

  let posSyms = 0;
  for (const sym of symbols) {
    const st = summarize(trades.filter((t) => t.symbol === sym), 10, Infinity);
    if (st.completedTrades > 0 && st.avgNetR > 0) posSyms += 1;
  }

  const gates = {
    minTotalTrades: base10.completedTrades >= th.minTotalTrades,
    minOosTrades: oos.completedTrades >= th.minOosTrades,
    minOosNetExpectancy: oos.avgNetR > th.minOosNetExpectancy,
    minOosProfitFactor: oos.profitFactor >= th.minOosProfitFactor,
    minOverallProfitFactor: base10.profitFactor >= th.minOverallProfitFactor,
    maxDrawdown: base10.maxDrawdownPct <= th.maxDrawdown * 100,
    walkForwardStability: wfPass / 4 >= th.minWalkForwardPositiveRatio
  };

  let qualificationStatus = "FAILED";
  if (base10.completedTrades < th.minTotalTrades || oos.completedTrades < th.minOosTrades) {
    qualificationStatus = "INSUFFICIENT_SAMPLE";
  } else if (Object.values(gates).every(Boolean)) {
    qualificationStatus = "QUALIFIED_FOR_REVIEW";
  } else if (base10.profitFactor >= 1.0 && oos.profitFactor >= 1.15 && !gates.maxDrawdown) {
    qualificationStatus = "RESEARCH_CANDIDATE";
  }

  strategyReports[stratKey] = {
    qualificationStatus,
    base10,
    capped3Portfolio: capped3,
    cost20,
    cost30,
    oos,
    longStats,
    shortStats,
    tf1h,
    tf4h,
    walkForward: { passed: wfPass, total: 4, folds },
    positiveSymbols: posSyms,
    totalSymbols: symbols.length,
    gates
  };
}

const allCombined = stratKeys.flatMap((k) => allTradesByStrategy[k]);
const ablation = {
  A_baseline: summarize(allCombined, 10, Infinity),
  B_regime_context: summarize(allCombined.filter((t) => t.regimeOk), 10, Infinity),
  C_mtf_aligned: summarize(allCombined.filter((t) => t.mtfOk), 10, Infinity),
  D_structural_confirmed: summarize(allCombined.filter((t) => t.structOk), 10, Infinity),
  E_volatility_suitable: summarize(allCombined.filter((t) => t.volOk), 10, Infinity),
  F_cross_market_aligned: summarize(allCombined.filter((t) => t.xmkOk), 10, Infinity),
  H_combined_deterministic: summarize(allCombined.filter((t) => t.regimeOk && t.mtfOk && t.structOk && t.volOk), 10, Infinity)
};

fs.mkdirSync(path.dirname(OUTPUT_PATH), { recursive: true });
fs.writeFileSync(OUTPUT_PATH, JSON.stringify({ datasetSha256, totalCandles: rows.length, strategyReports, ablation }, null, 2));

for (const k of stratKeys) {
  const r = strategyReports[k];
  console.log(
    `[${k}] status=${r.qualificationStatus} T=${r.base10.completedTrades} AMB=${r.base10.ambiguousCount} PF=${r.base10.profitFactor} OOS_PF=${r.oos.profitFactor} DD=${r.base10.maxDrawdownPct}% Capped3_DD=${r.capped3Portfolio.maxDrawdownPct}% CI95=[${r.base10.ci95NetR.low},${r.base10.ci95NetR.high}] WF=${r.walkForward.passed}/4 Syms+=${r.positiveSymbols}/19`
  );
}
console.log("Ablation:", JSON.stringify(ablation, null, 2));
