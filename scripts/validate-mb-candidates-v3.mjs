import fs from "node:fs";
import { simulateTradeOutcome } from "../packages/core/dist/trade-outcome.js";
import { COST_MODELS } from "../packages/core/dist/cost-model.js";
import { simulateChronologicalPortfolio } from "../packages/core/dist/portfolio-accounting.js";
import { runRollingWalkForward } from "../packages/core/dist/rolling-walk-forward.js";
import { analyzeTradeDependence } from "../packages/core/dist/dependence-analysis.js";
import { evaluateQualificationMaturity } from "../packages/core/dist/qualification-engine.js";

const datasetPath =
  process.argv[2] ??
  "/home/deploy/.gemini/antigravity-cli/brain/9a3de71a-4dbc-400b-92c5-43953cbe9c3a/scratch/extended_crypto_19_dataset_v2.json";
const candidatesPath =
  process.argv[3] ??
  "/home/deploy/.gemini/antigravity-cli/brain/25402dcb-1514-43d8-a627-2b11510b600a/scratch/surviving_candidates.json";
const outPath =
  process.argv[4] ??
  "/home/deploy/.gemini/antigravity-cli/brain/25402dcb-1514-43d8-a627-2b11510b600a/scratch/outcome_v3_mb_validation.json";

const rawCandles = JSON.parse(fs.readFileSync(datasetPath, "utf-8"));
const candidates = JSON.parse(fs.readFileSync(candidatesPath, "utf-8"));

const bySymTf = new Map();
for (const c of rawCandles) {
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
    complete: true,
  });
}
for (const arr of bySymTf.values()) {
  arr.sort((a, b) => a.openTime - b.openTime);
}

const HOUR_MS = 3_600_000;
const TF_MS = { "15m": 900_000, "1h": HOUR_MS, "4h": 4 * HOUR_MS, "1d": 24 * HOUR_MS };

function evaluateCandidate(cand, costModelKey = "cost-v2-20bps") {
  const tfMs = TF_MS[cand.timeframe] ?? HOUR_MS;
  const maxHoldBars = cand.maxHoldBars ?? 36;
  const holdMs = maxHoldBars * tfMs;
  const trades = [];

  for (let i = 0; i < cand.signals.length; i++) {
    const s = cand.signals[i];
    const candles = bySymTf.get(`${s.symbol}:${s.timeframe}`) ?? [];
    const ltfCandles = bySymTf.get(`${s.symbol}:15m`) ?? [];
    const subsequent = candles.filter((c) => c.openTime > s.evaluatedAt);
    const subLtf = ltfCandles.filter(
      (c) => c.openTime > s.evaluatedAt && c.openTime <= s.evaluatedAt + holdMs
    );
    if (subsequent.length === 0) continue;

    const outcome = simulateTradeOutcome({
      symbol: s.symbol,
      direction: s.direction,
      entry: s.entry,
      stopLoss: s.stopLoss,
      targets: [s.target],
      evaluatedAt: s.evaluatedAt,
      expiresAt: s.evaluatedAt + holdMs,
      subsequentCandles: subsequent.slice(0, maxHoldBars + 12),
      lowerTimeframeCandles: subLtf,
      costModel: COST_MODELS[costModelKey],
      expectedBarMs: tfMs,
    });

    if (!outcome.valid || !outcome.resolved || outcome.ambiguous) continue;
    trades.push({
      id: `${cand.hypothesisId}_${cand.variant}_${i}`,
      symbol: s.symbol,
      strategyKey: `${cand.hypothesisId}:${cand.variant}`,
      timeframe: s.timeframe,
      direction: s.direction,
      entryTimestamp: outcome.entryTimestamp,
      exitTimestamp: outcome.exitTimestamp ?? outcome.entryTimestamp + tfMs,
      grossReturnPct: outcome.grossReturnPct,
      netReturnPct: outcome.netReturnPct,
      realizedR: outcome.realizedR,
      netR: outcome.netR,
      resolved: outcome.resolved,
      ambiguous: outcome.ambiguous,
      outcomeReason: outcome.outcome,
      mfeR: outcome.mfeR,
      maeR: outcome.maeR,
      eventKey: `${s.symbol}:${s.timeframe}:${s.evaluatedAt}`,
      signalKey: `${cand.hypothesisId}_${cand.variant}_${s.symbol}_${s.evaluatedAt}`,
    });
  }

  trades.sort((a, b) => a.entryTimestamp - b.entryTimestamp);
  const splitIdx = Math.floor(trades.length * 0.7);
  const oosTrades = trades.slice(splitIdx);

  const portFull = simulateChronologicalPortfolio(trades, {
    initialCapital: 10000,
    riskPerTradePct: 1,
    maxConcurrentPositions: 5,
    onePerSymbol: true,
    cooldownAfterConsecutiveLosses: 2,
    cooldownDurationMs: 12 * HOUR_MS,
  });
  const portOos = simulateChronologicalPortfolio(oosTrades, {
    initialCapital: 10000,
    riskPerTradePct: 1,
    maxConcurrentPositions: 5,
    onePerSymbol: true,
    cooldownAfterConsecutiveLosses: 2,
    cooldownDurationMs: 12 * HOUR_MS,
  });

  const wf = runRollingWalkForward(trades, {
    mode: "ROLLING",
    trainDays: 90,
    valDays: 30,
    testDays: 30,
    stepDays: 30,
    embargoHours: 24,
    riskPerTradePct: 1,
  });

  const dep = analyzeTradeDependence({
    trades: trades.map((t) => ({
      signalKey: t.signalKey,
      eventKey: t.eventKey,
      symbol: t.symbol,
      entryTimestamp: t.entryTimestamp,
      netR: t.netR,
    })),
    experimentsTested: 6,
  });

  // Cross-symbol consistency: >= 50% of traded symbols have positive net R and no single symbol > 50% of total profit
  const symNetR = new Map();
  let totalPosR = 0;
  for (const t of trades) {
    symNetR.set(t.symbol, (symNetR.get(t.symbol) ?? 0) + t.netR);
  }
  let posSyms = 0;
  let maxSymShare = 0;
  for (const v of symNetR.values()) {
    if (v > 0) {
      posSyms++;
      totalPosR += v;
    }
  }
  if (totalPosR > 0) {
    for (const v of symNetR.values()) {
      if (v > 0) maxSymShare = Math.max(maxSymShare, v / totalPosR);
    }
  }
  const crossSymbolConsistent = symNetR.size >= 5 && posSyms / symNetR.size >= 0.5 && maxSymShare <= 0.5;

  const qual = evaluateQualificationMaturity({
    candidateId: `${cand.hypothesisId}:${cand.variant}`,
    dataQualityValid: true,
    implementationValid: true,
    noLookahead: true,
    noDuplicateEventInflation: true,
    totalTrades: portFull.acceptedPositions,
    oosTrades: portOos.acceptedPositions,
    effectiveSampleSize: dep.effectiveSampleSize,
    overallPf: portFull.individualTradeR.profitFactor,
    oosPf: portOos.individualTradeR.profitFactor,
    oosNetExpectancy: portOos.individualTradeR.avgNetR,
    maxDrawdownPct: portFull.drawdown.maxDrawdownPct,
    walkForwardPositiveRatio: wf.evaluatedFolds > 0 ? wf.positiveFoldPct / 100 : 0,
    crossSymbolConsistent,
    forwardShadowCompletedCount: 0,
  });

  const avgMfe = trades.length ? trades.reduce((s, t) => s + (t.mfeR ?? 0), 0) / trades.length : 0;
  const avgMae = trades.length ? trades.reduce((s, t) => s + (t.maeR ?? 0), 0) / trades.length : 0;

  return {
    candidateId: `${cand.hypothesisId}:${cand.variant}`,
    costModel: costModelKey,
    authoritativeEngine: "outcome-v3",
    signalsInput: cand.signals.length,
    resolvedNonAmbiguousTrades: trades.length,
    avgMfeR: Number(avgMfe.toFixed(4)),
    avgMaeR: Number(avgMae.toFixed(4)),
    symbolStats: {
      totalSymbols: symNetR.size,
      positiveSymbols: posSyms,
      maxSingleSymbolProfitShare: Number(maxSymShare.toFixed(4)),
      crossSymbolConsistent,
    },
    portfolioFull: {
      acceptedPositions: portFull.acceptedPositions,
      profitFactor: portFull.individualTradeR.profitFactor,
      avgNetR: portFull.individualTradeR.avgNetR,
      maxDrawdownPct: portFull.drawdown.maxDrawdownPct,
      compoundedReturnPct: portFull.sizedPortfolio.compoundedReturnPct,
    },
    portfolioOos: {
      acceptedPositions: portOos.acceptedPositions,
      profitFactor: portOos.individualTradeR.profitFactor,
      avgNetR: portOos.individualTradeR.avgNetR,
      maxDrawdownPct: portOos.drawdown.maxDrawdownPct,
    },
    rollingWalkForward: {
      totalFolds: wf.totalFolds,
      evaluatedFolds: wf.evaluatedFolds,
      positiveFolds: wf.positiveFolds,
      positiveFoldPct: wf.positiveFoldPct,
      medianTestPf: wf.medianTestPf,
      worstTestPf: wf.worstTestPf,
    },
    dependence: {
      rawTradeCount: dep.rawTradeCount,
      uniqueClusterCount: dep.uniqueClusterCount,
      effectiveSampleSize: dep.effectiveSampleSize,
      clusterMeanNetR: dep.clusterMeanNetR,
      clusterCi95: dep.clusterCi95,
      statisticallySignificantAfterMultipleTesting: dep.statisticallySignificantAfterMultipleTesting,
    },
    qualification: qual,
  };
}

const results = [];
for (const cand of candidates) {
  const base = evaluateCandidate(cand, "cost-v2-20bps");
  const costSensitivity = {};
  for (const cm of ["cost-v1-10bps", "cost-v2-20bps", "cost-v3-30bps", "cost-v2-tiered"]) {
    const r = cm === "cost-v2-20bps" ? base : evaluateCandidate(cand, cm);
    costSensitivity[cm] = {
      fullPf: r.portfolioFull.profitFactor,
      oosPf: r.portfolioOos.profitFactor,
      avgNetR: r.portfolioFull.avgNetR,
      maxDdPct: r.portfolioFull.maxDrawdownPct,
    };
  }
  results.push({ ...base, costSensitivity });
}

fs.writeFileSync(outPath, JSON.stringify(results, null, 2));
console.log(JSON.stringify(results, null, 2));
