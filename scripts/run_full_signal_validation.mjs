#!/usr/bin/env node
/**
 * Stage 3, 9 & 10: Full 19-Symbol Signal Backtesting, Intelligence Ablation (A-I),
 * Regime/MTF Cross-Market Validation & Shadow Outcome Tracking.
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
  evaluateSignalWithIntelligence,
  evaluateStrategy,
  STRATEGY_DEFINITIONS,
  trackShadowSignalOutcome
} from "../packages/core/dist/index.js";

const DATASET_PATH =
  process.argv[2] ??
  "/home/deploy/.gemini/antigravity-cli/brain/b1fdd4ea-f228-4956-95ff-dd558c6baf2b/scratch/full_crypto_19_dataset.json";
const OUTPUT_PATH =
  process.argv[3] ??
  "/home/deploy/.gemini/antigravity-cli/brain/b1fdd4ea-f228-4956-95ff-dd558c6baf2b/scratch/full_signal_validation_results.json";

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

const ROUND_TRIP_BPS = 10; // 5 bps fee/side? 10 bps base round-trip (5*2? conservative 10 bps fee+spread+slip)
const RISK_FRACTION = 0.01;

function summarizeTrades(trades) {
  const n = trades.length;
  if (n === 0) {
    return {
      trades: 0,
      winRate: 0,
      grossProfit: 0,
      grossLoss: 0,
      netExpectancy: 0,
      profitFactor: 0,
      maxDrawdown: 0,
      compReturn: 0,
      avgR: 0,
      avgHoldHours: 0,
      maxConsecLosses: 0,
      avgMaePct: 0,
      avgMfePct: 0
    };
  }
  let wins = 0;
  let grossProfit = 0;
  let grossLoss = 0;
  let netSum = 0;
  let rSum = 0;
  let holdSum = 0;
  let maeSum = 0;
  let mfeSum = 0;
  let eq = 1.0;
  let peak = 1.0;
  let maxDd = 0;
  let curStreak = 0;
  let maxStreak = 0;

  const ordered = [...trades].sort((a, b) => a.entryTime - b.entryTime);
  for (const t of ordered) {
    const netRet = t.netReturnPct / 100;
    const stopFrac = Math.max(0.002, t.stopDistPct / 100);
    const r = netRet / stopFrac;
    const pnl = RISK_FRACTION * r;
    if (netRet > 0) {
      wins += 1;
      grossProfit += pnl;
      curStreak = 0;
    } else {
      grossLoss += Math.abs(pnl);
      curStreak += 1;
      if (curStreak > maxStreak) maxStreak = curStreak;
    }
    netSum += pnl;
    rSum += r;
    holdSum += t.holdingHours;
    maeSum += t.maePct;
    mfeSum += t.mfePct;
    eq *= 1 + pnl;
    if (eq > peak) peak = eq;
    const dd = (peak - eq) / peak;
    if (dd > maxDd) maxDd = dd;
  }

  return {
    trades: n,
    winRate: Number((wins / n).toFixed(4)),
    grossProfit: Number(grossProfit.toFixed(4)),
    grossLoss: Number(grossLoss.toFixed(4)),
    netExpectancy: Number((netSum / n).toFixed(6)),
    profitFactor: grossLoss > 0 ? Number((grossProfit / grossLoss).toFixed(4)) : grossProfit > 0 ? 999 : 0,
    maxDrawdown: Number(maxDd.toFixed(4)),
    compReturn: Number((eq - 1).toFixed(4)),
    avgR: Number((rSum / n).toFixed(4)),
    avgHoldHours: Number((holdSum / n).toFixed(2)),
    maxConsecLosses: maxStreak,
    avgMaePct: Number((maeSum / n).toFixed(4)),
    avgMfePct: Number((mfeSum / n).toFixed(4))
  };
}

// Stage 3: Regime & MTF distributions across all 19 symbols (4h primary)
const regimeDist = {};
const mtfDist = {};
for (const sym of symbols) {
  const d1 = byPair.get(`${sym}|1d`) ?? [];
  const h4 = byPair.get(`${sym}|4h`) ?? [];
  const h1 = byPair.get(`${sym}|1h`) ?? [];
  const m15 = byPair.get(`${sym}|15m`) ?? [];
  for (let i = 80; i < h4.length; i += 20) {
    const ts = h4[i].closeTime;
    const reg = detectMarketRegime(h4.slice(Math.max(0, i - 120), i + 1));
    regimeDist[reg.regime] = (regimeDist[reg.regime] ?? 0) + 1;
    const mtf = analyzeMultiTimeframe({
      symbol: sym,
      snapshotTimestamp: ts,
      candlesByTimeframe: { "1d": d1, "4h": h4, "1h": h1, "15m": m15 }
    });
    mtfDist[mtf.structuralAlignment] = (mtfDist[mtf.structuralAlignment] ?? 0) + 1;
  }
}

// Stage 9: Backtest all 6 strategies across 19 symbols on 1h (with 4h HTF)
const stratKeys = Object.keys(STRATEGY_DEFINITIONS);
const allTradesByStrategy = Object.fromEntries(stratKeys.map((k) => [k, []]));
const btcH4 = byPair.get("BTCUSDT|4h") ?? [];

for (const sym of symbols) {
  const h1 = byPair.get(`${sym}|1h`) ?? [];
  const h4 = byPair.get(`${sym}|4h`) ?? [];
  const d1 = byPair.get(`${sym}|1d`) ?? [];
  const splitIdx = Math.floor(h1.length * 0.7);
  const splitCut = h1[splitIdx]?.closeTime ?? 0;

  for (let i = 100; i < h1.length - 48; i += 2) {
    const entryWin = h1.slice(Math.max(0, i - 200), i + 1);
    const sigTime = h1[i].closeTime;
    const trendWin = h4.filter((b) => b.closeTime <= sigTime).slice(-200);
    if (trendWin.length < 60) continue;

    let cachedRegime = null;
    let cachedMtf = null;
    let cachedStruct = null;
    let cachedBtcRegime = null;

    for (const stratKey of stratKeys) {
      const res = evaluateStrategy(stratKey, {
        symbol: sym,
        timeframe: "1h",
        entryCandles: entryWin,
        trendCandles: trendWin
      });
      if (!res) continue;

      const riskCheck = assessSignalRisk({
        direction: res.direction,
        entry: res.candidate.entry,
        stopLoss: res.candidate.stopLoss,
        targets: res.candidate.targets,
        policy: { minimumRewardRisk: 2, maximumStopDistancePct: 5, maxTargets: 2 }
      });
      if (!riskCheck.valid) continue;

      if (!cachedRegime) cachedRegime = detectMarketRegime(entryWin);
      if (!cachedMtf) {
        cachedMtf = analyzeMultiTimeframe({
          symbol: sym,
          snapshotTimestamp: sigTime,
          candlesByTimeframe: { "1d": d1, "4h": trendWin, "1h": entryWin }
        });
      }
      if (!cachedStruct) cachedStruct = analyzeMarketStructure(entryWin.slice(-80), 2, 2);
      if (!cachedBtcRegime) {
        const btcSlice = btcH4.filter((b) => b.closeTime <= sigTime).slice(-100);
        cachedBtcRegime = detectMarketRegime(btcSlice);
      }

      const outcome = trackShadowSignalOutcome({
        direction: res.direction,
        entry: res.candidate.entry,
        stopLoss: res.candidate.stopLoss,
        targets: res.candidate.targets,
        evaluatedAt: sigTime,
        expiresAt: sigTime + 48 * 3_600_000,
        subsequentCandles: h1.slice(i + 1, i + 50),
        roundTripCostBps: ROUND_TRIP_BPS
      });
      if (!outcome.resolved) continue;

      const dirBias = res.direction === "LONG" ? "BULLISH" : "BEARISH";
      const regimeOk =
        cachedRegime.directionalBias === dirBias ||
        (stratKey === "support-resistance-rejection" && cachedRegime.regime === "RANGING");
      const mtfOk =
        cachedMtf.structuralAlignment === "STRONG_ALIGNMENT" ||
        cachedMtf.structuralAlignment === "PARTIAL_ALIGNMENT";
      const structOk = cachedStruct.trend === (res.direction === "LONG" ? "up" : "down");
      const volOk = cachedRegime.volatilityState !== "CONTRACTION";
      const xmkOk = cachedBtcRegime.directionalBias === "NEUTRAL" || cachedBtcRegime.directionalBias === dirBias;

      allTradesByStrategy[stratKey].push({
        symbol: sym,
        direction: res.direction,
        entryTime: sigTime,
        isOos: sigTime >= splitCut,
        fold: Math.min(3, Math.floor(((i - 100) / Math.max(1, h1.length - 148)) * 4)),
        stopDistPct: riskCheck.stopDistancePct,
        netReturnPct: outcome.netReturnPct,
        holdingHours: outcome.holdingHours,
        maePct: outcome.maePct,
        mfePct: outcome.mfePct,
        regime: cachedRegime.regime,
        regimeOk,
        mtfOk,
        structOk,
        volOk,
        xmkOk
      });
    }
  }
}

const strategyReports = {};
for (const stratKey of stratKeys) {
  const trades = allTradesByStrategy[stratKey];
  const overall = summarizeTrades(trades);
  const oos = summarizeTrades(trades.filter((t) => t.isOos));
  const longStats = summarizeTrades(trades.filter((t) => t.direction === "LONG"));
  const shortStats = summarizeTrades(trades.filter((t) => t.direction === "SHORT"));

  const folds = [0, 1, 2, 3].map((f) => summarizeTrades(trades.filter((t) => t.fold === f)));
  const wfPass = folds.filter((f) => f.trades > 0 && f.netExpectancy > 0).length;

  const bySymbol = {};
  let posSyms = 0;
  for (const sym of symbols) {
    const st = summarizeTrades(trades.filter((t) => t.symbol === sym));
    bySymbol[sym] = st;
    if (st.trades > 0 && st.netExpectancy > 0) posSyms += 1;
  }

  const th = DEFAULT_PROMOTION_THRESHOLDS;
  const gates = {
    minTotalTrades: overall.trades >= th.minTotalTrades,
    minOosTrades: oos.trades >= th.minOosTrades,
    minOosNetExpectancy: oos.netExpectancy > th.minOosNetExpectancy,
    minOosProfitFactor: oos.profitFactor >= th.minOosProfitFactor,
    minOverallProfitFactor: overall.profitFactor >= th.minOverallProfitFactor,
    maxDrawdown: overall.maxDrawdown <= th.maxDrawdown,
    walkForwardStability: wfPass / 4 >= th.minWalkForwardPositiveRatio
  };

  strategyReports[stratKey] = {
    overall,
    oos,
    longStats,
    shortStats,
    walkForward: { passed: wfPass, total: 4, folds },
    positiveSymbols: posSyms,
    totalSymbols: symbols.length,
    gates,
    allGatesPass: Object.values(gates).every(Boolean),
    bySymbol
  };
}

// Intelligence Ablation (A-I) aggregated across all 6 strategies
const allCombined = stratKeys.flatMap((k) => allTradesByStrategy[k]);
const ablation = {
  A_baseline: summarizeTrades(allCombined),
  B_regime_context: summarizeTrades(allCombined.filter((t) => t.regimeOk)),
  C_mtf_aligned: summarizeTrades(allCombined.filter((t) => t.mtfOk)),
  D_structural_confirmed: summarizeTrades(allCombined.filter((t) => t.structOk)),
  E_volatility_suitable: summarizeTrades(allCombined.filter((t) => t.volOk)),
  F_cross_market_aligned: summarizeTrades(allCombined.filter((t) => t.xmkOk)),
  G_H_combined_no_ai: summarizeTrades(allCombined.filter((t) => t.regimeOk && t.mtfOk && t.structOk && t.volOk)),
  I_combined_with_ai_note: "Identical deterministic trades to G/H; AI explanations never alter entry/SL/TP or eligibility"
};

const output = {
  datasetPath: DATASET_PATH,
  datasetSha256,
  totalCandles: rows.length,
  symbolsCount: symbols.length,
  regimeDist19Symbols4h: regimeDist,
  mtfDist19Symbols: mtfDist,
  strategyReports,
  ablation,
  shadowMonitoring: {
    totalResolvedEvaluations: allCombined.length,
    eligiblePublished: 0,
    note: "All strategies remain disabled and unapproved; shadow mode only"
  }
};

fs.mkdirSync(path.dirname(OUTPUT_PATH), { recursive: true });
fs.writeFileSync(OUTPUT_PATH, JSON.stringify(output, null, 2));
console.log("Ablation summary:", JSON.stringify(ablation, null, 2));
for (const k of stratKeys) {
  const r = strategyReports[k];
  console.log(
    `[${k}] T=${r.overall.trades} OOS=${r.oos.trades} PF=${r.overall.profitFactor} OOS_PF=${r.oos.profitFactor} DD=${r.overall.maxDrawdown} WF=${r.walkForward.passed}/4 Syms+=${r.positiveSymbols}/19 Pass=${r.allGatesPass}`
  );
}
