import fs from "node:fs";
import path from "node:path";
import { simulateTradeOutcome } from "../packages/core/dist/trade-outcome.js";
import { COST_MODELS } from "../packages/core/dist/cost-model.js";
import { simulateChronologicalPortfolio } from "../packages/core/dist/portfolio-accounting.js";
import { runRollingWalkForward } from "../packages/core/dist/rolling-walk-forward.js";
import { analyzeTradeDependence } from "../packages/core/dist/dependence-analysis.js";
import { evaluateQualificationMaturity } from "../packages/core/dist/qualification-engine.js";

const datasetPath = process.argv[2] ?? "/home/deploy/.gemini/antigravity-cli/brain/9a3de71a-4dbc-400b-92c5-43953cbe9c3a/scratch/extended_crypto_19_dataset_v2.json";
const signalsPath = process.argv[3] ?? "/home/deploy/.gemini/antigravity-cli/brain/9a3de71a-4dbc-400b-92c5-43953cbe9c3a/scratch/hyp_a_1h_short_signals.json";
const outPath = process.argv[4] ?? "/home/deploy/.gemini/antigravity-cli/brain/9a3de71a-4dbc-400b-92c5-43953cbe9c3a/scratch/outcome_v3_validation.json";

const rawCandles = JSON.parse(fs.readFileSync(datasetPath, "utf-8"));
const signals = JSON.parse(fs.readFileSync(signalsPath, "utf-8"));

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
const DAY_MS = 86_400_000;
const trades = [];

for (let i = 0; i < signals.length; i++) {
  const s = signals[i];
  const candles = bySymTf.get(`${s.symbol}:${s.timeframe}`) ?? [];
  const ltfCandles = bySymTf.get(`${s.symbol}:15m`) ?? [];
  const subsequent = candles.filter((c) => c.openTime > s.evaluatedAt);
  const subLtf = ltfCandles.filter((c) => c.openTime > s.evaluatedAt && c.openTime <= s.evaluatedAt + 36 * HOUR_MS);
  if (subsequent.length === 0) continue;

  const outcome = simulateTradeOutcome({
    symbol: s.symbol,
    direction: s.direction,
    entry: s.entry,
    stopLoss: s.stopLoss,
    targets: [s.target],
    evaluatedAt: s.evaluatedAt,
    expiresAt: s.evaluatedAt + 36 * HOUR_MS,
    subsequentCandles: subsequent.slice(0, 60),
    lowerTimeframeCandles: subLtf,
    costModel: COST_MODELS["cost-v2-20bps"],
    expectedBarMs: HOUR_MS,
  });

  if (!outcome.valid || !outcome.resolved || outcome.ambiguous) continue;
  trades.push({
    id: `hyp_a_short_${i}`,
    symbol: s.symbol,
    strategyKey: "hyp_liquidity_sweep_reversal_short",
    timeframe: s.timeframe,
    direction: s.direction,
    entryTimestamp: outcome.entryTimestamp,
    exitTimestamp: outcome.exitTimestamp ?? outcome.entryTimestamp + HOUR_MS,
    grossReturnPct: outcome.grossReturnPct,
    netReturnPct: outcome.netReturnPct,
    realizedR: outcome.realizedR,
    netR: outcome.netR,
    resolved: outcome.resolved,
    ambiguous: outcome.ambiguous,
    eventKey: `${s.symbol}:${s.timeframe}:${s.evaluatedAt}`,
    signalKey: `hyp_a_short_${s.symbol}_${s.evaluatedAt}`,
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
  experimentsTested: 3,
});

const qual = evaluateQualificationMaturity({
  candidateId: "HYP-LIQUIDITY-SWEEP-REVERSAL:1h_SHORT",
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
  walkForwardPositiveRatio: wf.positiveFoldPct / 100,
  crossSymbolConsistent: false,
  forwardShadowCompletedCount: 0,
});

const output = {
  authoritativeEngine: "outcome-v3",
  signalsInput: signals.length,
  resolvedNonAmbiguousTrades: trades.length,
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

fs.writeFileSync(outPath, JSON.stringify(output, null, 2));
console.log(JSON.stringify(output, null, 2));
