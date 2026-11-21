#!/usr/bin/env node
/**
 * Stages 3-10 & 12: Extended 365-Day Rolling Walk-Forward, Dependence-Aware
 * Statistical Validation, EMA 1h SHORT / LOW-VOL / Combined Hypothesis,
 * Parameter Stability, and Range Breakout Retest Evaluation.
 */
import fs from "node:fs";
import crypto from "node:crypto";
import path from "node:path";

import {
  analyzeTradeDependence,
  CORE_STRATEGY_REGISTRY,
  COST_MODELS,
  detectMarketRegimeV2,
  evaluateQualificationMaturity,
  evaluateStrategyWithIntegrity,
  InMemoryEventDeduplicationStore,
  runRollingWalkForward,
  simulateChronologicalPortfolio,
  simulateTradeOutcome,
  StrategyEvaluationRegistry
} from "../packages/core/dist/index.js";

const DATASET_PATH =
  process.argv[2] ??
  "/home/deploy/.gemini/antigravity-cli/brain/9a3de71a-4dbc-400b-92c5-43953cbe9c3a/scratch/extended_crypto_19_dataset_v2.json";
const OUTPUT_PATH =
  process.argv[3] ??
  "/home/deploy/.gemini/antigravity-cli/brain/9a3de71a-4dbc-400b-92c5-43953cbe9c3a/scratch/extended_robustness_results.json";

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

const TF_PLANS = [
  { tf: "1h", trendTf: "4h", ltf: "15m", expiryMs: 48 * 3_600_000, subBars: 49, barMs: 3_600_000 },
  { tf: "4h", trendTf: "1d", ltf: "1h", expiryMs: 96 * 3_600_000, subBars: 25, barMs: 4 * 3_600_000 }
];
const STRATEGIES = ["ema-trend-pullback", "range-breakout-retest"];

console.log(`Loaded ${rows.length} extended candles (SHA=${datasetSha256.slice(0, 12)}) across ${symbols.length} symbols.`);

function extractSignals(strategyOverrides = {}) {
  const registry = new StrategyEvaluationRegistry(CORE_STRATEGY_REGISTRY);
  const dedupeStore = new InMemoryEventDeduplicationStore();
  const priorByStrat = new Map(STRATEGIES.map((s) => [s, []]));
  const tradesByStrat = new Map(STRATEGIES.map((s) => [s, []]));

  for (const symbol of symbols) {
    const m15 = byPair.get(`${symbol}|15m`) ?? [];
    const h1 = byPair.get(`${symbol}|1h`) ?? [];
    const h4 = byPair.get(`${symbol}|4h`) ?? [];
    const d1 = byPair.get(`${symbol}|1d`) ?? [];

    for (const plan of TF_PLANS) {
      const entry = plan.tf === "1h" ? h1 : h4;
      const trend = plan.trendTf === "4h" ? h4 : d1;
      const ltf = plan.ltf === "15m" ? m15 : h1;
      if (entry.length < 160 || trend.length < 60) continue;

      for (let i = 100; i < entry.length - plan.subBars; i++) {
        const windowEntry = entry.slice(Math.max(0, i - 199), i + 1);
        const last = windowEntry[windowEntry.length - 1];
        const trendWindow = trend.filter((c) => c.closeTime <= last.closeTime).slice(-120);
        if (trendWindow.length < 52) continue;
        const subsequent = entry.slice(i + 1, i + 1 + plan.subBars);
        const ltfSub = ltf.filter((c) => c.openTime > last.closeTime && c.closeTime <= last.closeTime + plan.expiryMs);

        for (const strategyKey of STRATEGIES) {
          if (strategyOverrides.onlyStrategy && strategyOverrides.onlyStrategy !== strategyKey) continue;
          if (strategyOverrides.onlyTf && strategyOverrides.onlyTf !== plan.tf) continue;
          const priorList = priorByStrat.get(strategyKey).map((p) => ({
            ...p,
            isActive: p.resolvedAt ? last.closeTime < p.resolvedAt : false
          }));

          const res = evaluateStrategyWithIntegrity({
            symbol,
            provider: "binance_usdm",
            market: "crypto_perpetual",
            timeframe: plan.tf,
            confirmationTimeframe: plan.trendTf,
            entryCandles: windowEntry,
            trendCandles: trendWindow,
            higherTimeframeCandles: { "1d": d1, "4h": h4, "1h": h1, "15m": m15 },
            strategyId: strategyKey,
            strategyConfig: strategyOverrides.params,
            registry,
            dedupeStore,
            priorSignals: priorList,
            allowShadowWhenDisabled: true,
            instrumentAvailable: true,
            dataQualityState: "HEALTHY"
          });

          if (res.status === "NO_SETUP" || res.status === "REJECTED" || !res.strategyResult || !res.candidate || !res.signalKey) continue;

          const regEntry = detectMarketRegimeV2({
            instrument: symbol,
            timeframe: plan.tf,
            candles: windowEntry,
            evaluationTimestamp: last.closeTime
          });

          const out20 = simulateTradeOutcome({
            symbol,
            direction: res.strategyResult.direction,
            entry: res.candidate.entry,
            stopLoss: res.candidate.stopLoss,
            targets: res.candidate.targets,
            evaluatedAt: last.closeTime,
            expiresAt: last.closeTime + plan.expiryMs,
            subsequentCandles: subsequent,
            lowerTimeframeCandles: ltfSub,
            costModel: COST_MODELS["cost-v2-20bps"],
            expectedBarMs: plan.barMs
          });

          priorByStrat.get(strategyKey).push({
            signalKey: res.signalKey,
            eventKey: res.canonicalEvent.eventKey,
            instrument: symbol,
            strategyKey,
            timeframe: plan.tf,
            direction: res.strategyResult.direction,
            evaluatedAt: last.closeTime,
            resolvedAt: out20.exitTimestamp ?? last.closeTime + plan.expiryMs,
            isActive: false
          });

          tradesByStrat.get(strategyKey).push({
            id: res.signalKey,
            signalKey: res.signalKey,
            eventKey: res.canonicalEvent.eventKey,
            symbol,
            strategyKey,
            timeframe: plan.tf,
            direction: res.strategyResult.direction,
            entryTimestamp: last.closeTime,
            exitTimestamp: out20.exitTimestamp ?? last.closeTime + plan.expiryMs,
            grossReturnPct: out20.grossReturnPct ?? 0,
            netReturnPct: out20.netReturnPct ?? 0,
            realizedR: out20.realizedR ?? 0,
            netR: out20.netR ?? 0,
            resolved: out20.resolved,
            ambiguous: out20.ambiguous,
            regimeV2: regEntry,
            entry: res.candidate.entry,
            stopLoss: res.candidate.stopLoss,
            targets: res.candidate.targets,
            subsequentCandles: subsequent,
            lowerTimeframeCandles: ltfSub,
            barMs: plan.barMs,
            expiresAt: last.closeTime + plan.expiryMs
          });
        }
      }
    }
  }
  return tradesByStrat;
}

const baseMap = extractSignals();
const emaAll = baseMap.get("ema-trend-pullback");
const ema1h = emaAll.filter((t) => t.timeframe === "1h");
const ema4h = emaAll.filter((t) => t.timeframe === "4h");
const rbrAll = baseMap.get("range-breakout-retest");

console.log(`Extracted 365d signals: ema-1h=${ema1h.length}, ema-4h=${ema4h.length}, rbr=${rbrAll.length}`);

function evaluateCandidate(name, trades, experimentsTested = 5) {
  const resolved = trades.filter((t) => t.resolved && !t.ambiguous).sort((a, b) => a.entryTimestamp - b.entryTimestamp);
  const costSummary = {};
  for (const cmKey of ["cost-v1-10bps", "cost-v2-20bps", "cost-v3-30bps", "cost-v4-50bps"]) {
    const cm = COST_MODELS[cmKey];
    const sim = resolved.map((t) => {
      const o = simulateTradeOutcome({
        symbol: t.symbol,
        direction: t.direction,
        entry: t.entry,
        stopLoss: t.stopLoss,
        targets: t.targets,
        evaluatedAt: t.entryTimestamp,
        expiresAt: t.expiresAt,
        subsequentCandles: t.subsequentCandles,
        lowerTimeframeCandles: t.lowerTimeframeCandles,
        costModel: cm,
        expectedBarMs: t.barMs
      });
      return { ...t, exitTimestamp: o.exitTimestamp ?? t.exitTimestamp, grossReturnPct: o.grossReturnPct ?? 0, netReturnPct: o.netReturnPct ?? 0, realizedR: o.realizedR ?? 0, netR: o.netR ?? 0, resolved: o.resolved, ambiguous: o.ambiguous };
    });
    const p = simulateChronologicalPortfolio(sim, { initialCapital: 10000, riskPerTradePct: 1, maxConcurrentPositions: null, onePerSymbol: false });
    costSummary[cmKey] = {
      trades: p.acceptedPositions,
      pf: p.individualTradeR.profitFactor,
      avgNetR: p.individualTradeR.avgNetR,
      compReturnPct: p.sizedPortfolio.compoundedReturnPct,
      maxDrawdownPct: p.drawdown.maxDrawdownPct
    };
  }

  const wf180 = runRollingWalkForward(resolved, { mode: "ROLLING", trainDays: 180, valDays: 30, testDays: 30, stepDays: 30, embargoHours: 24 });
  const wf90 = runRollingWalkForward(resolved, { mode: "ROLLING", trainDays: 90, valDays: 30, testDays: 30, stepDays: 30, embargoHours: 24 });
  const dep = analyzeTradeDependence({ trades: resolved, clusterWindowMs: 4 * 3_600_000, blockSize: 5, resamples: 500, experimentsTested });

  const oosSlice = resolved.slice(Math.floor(resolved.length * 0.8));
  const oosPort = simulateChronologicalPortfolio(oosSlice, { initialCapital: 10000, riskPerTradePct: 1, maxConcurrentPositions: null, onePerSymbol: false });

  // Calendar quarter breakdown
  const byMonth = {};
  for (const t of resolved) {
    const m = new Date(t.entryTimestamp).toISOString().slice(0, 7);
    (byMonth[m] ??= []).push(t);
  }
  const monthly = Object.fromEntries(
    Object.entries(byMonth).map(([m, arr]) => {
      const p = simulateChronologicalPortfolio(arr, { initialCapital: 10000, riskPerTradePct: 1, maxConcurrentPositions: null, onePerSymbol: false });
      return [m, { trades: arr.length, pf: p.individualTradeR.profitFactor, avgNetR: p.individualTradeR.avgNetR }];
    })
  );

  // Symbol consistency
  const bySym = {};
  for (const t of resolved) (bySym[t.symbol] ??= []).push(t);
  const profSym = Object.values(bySym).filter((arr) => arr.reduce((s, t) => s + t.netR, 0) > 0).length;

  const m20 = costSummary["cost-v2-20bps"];
  const qual = evaluateQualificationMaturity({
    candidateId: name,
    dataQualityValid: true,
    implementationValid: true,
    noLookahead: true,
    noDuplicateEventInflation: true,
    totalTrades: m20.trades,
    oosTrades: oosSlice.length,
    effectiveSampleSize: dep.effectiveSampleSize,
    overallPf: m20.pf,
    oosPf: oosPort.individualTradeR.profitFactor,
    oosNetExpectancy: oosPort.individualTradeR.avgNetR,
    maxDrawdownPct: m20.maxDrawdownPct,
    walkForwardPositiveRatio: wf90.positiveFoldPct / 100,
    crossSymbolConsistent: profSym >= Math.floor(Object.keys(bySym).length / 2),
    forwardShadowCompletedCount: 0
  });

  return {
    name,
    costSummary,
    oos20bps: {
      trades: oosSlice.length,
      pf: oosPort.individualTradeR.profitFactor,
      avgNetR: oosPort.individualTradeR.avgNetR,
      maxDrawdownPct: oosPort.drawdown.maxDrawdownPct
    },
    rollingWf180: { folds: wf180.evaluatedFolds, posPct: wf180.positiveFoldPct, medPf: wf180.medianTestPf, worstPf: wf180.worstTestPf },
    rollingWf90: { folds: wf90.evaluatedFolds, posPct: wf90.positiveFoldPct, medPf: wf90.medianTestPf, worstPf: wf90.worstTestPf, foldsDetail: wf90.folds },
    dependence: dep,
    profitableSymbols: `${profSym}/${Object.keys(bySym).length}`,
    monthly,
    qualification: qual
  };
}

const candidates = [
  evaluateCandidate("EMA-1H-BASE-365D", ema1h, 5),
  evaluateCandidate("EMA-1H-SHORT-365D", ema1h.filter((t) => t.direction === "SHORT"), 5),
  evaluateCandidate("EMA-1H-LOWVOL-365D", ema1h.filter((t) => t.regimeV2.volatilityState === "LOW" || t.regimeV2.volatilityState === "VERY_LOW"), 5),
  evaluateCandidate(
    "HYP-EMA-1H-SHORT-LOWVOL-365D",
    ema1h.filter((t) => t.direction === "SHORT" && (t.regimeV2.volatilityState === "LOW" || t.regimeV2.volatilityState === "VERY_LOW")),
    5
  ),
  evaluateCandidate(
    "HYP-EMA-1H-SHORT-LOWVOL-STRUCT-365D",
    ema1h.filter(
      (t) =>
        t.direction === "SHORT" &&
        (t.regimeV2.volatilityState === "LOW" || t.regimeV2.volatilityState === "VERY_LOW") &&
        t.regimeV2.structureState === "BEARISH_STRUCTURE"
    ),
    5
  ),
  evaluateCandidate("EMA-4H-BASE-365D", ema4h, 5),
  evaluateCandidate("RBR-ALL-365D", rbrAll, 5)
];

// Stage 8: Parameter Stability Neighborhood on ema-1h (3 EMA pairs x 3 stop multiples = 5 preregistered neighbors)
const paramNeighbors = [
  { label: "ema_15_40_stop_1.5", params: { emaFast: 15, emaSlow: 40, stopAtrMultiple: 1.5 } },
  { label: "ema_20_50_stop_1.25", params: { emaFast: 20, emaSlow: 50, stopAtrMultiple: 1.25 } },
  { label: "ema_20_50_stop_1.5_BASE", params: { emaFast: 20, emaSlow: 50, stopAtrMultiple: 1.5 } },
  { label: "ema_20_50_stop_1.75", params: { emaFast: 20, emaSlow: 50, stopAtrMultiple: 1.75 } },
  { label: "ema_25_60_stop_1.5", params: { emaFast: 25, emaSlow: 60, stopAtrMultiple: 1.5 } }
];
const parameterStability = [];
for (const pn of paramNeighbors) {
  const m = extractSignals({ onlyStrategy: "ema-trend-pullback", onlyTf: "1h", params: pn.params });
  const tr = m.get("ema-trend-pullback").filter((t) => t.resolved && !t.ambiguous);
  const pAll = simulateChronologicalPortfolio(tr, { initialCapital: 10000, riskPerTradePct: 1, maxConcurrentPositions: null, onePerSymbol: false });
  const pShort = simulateChronologicalPortfolio(tr.filter((t) => t.direction === "SHORT"), { initialCapital: 10000, riskPerTradePct: 1, maxConcurrentPositions: null, onePerSymbol: false });
  parameterStability.push({
    label: pn.label,
    allTrades: pAll.acceptedPositions,
    allPf: pAll.individualTradeR.profitFactor,
    allDd: pAll.drawdown.maxDrawdownPct,
    shortTrades: pShort.acceptedPositions,
    shortPf: pShort.individualTradeR.profitFactor,
    shortDd: pShort.drawdown.maxDrawdownPct
  });
}

const out = {
  generatedAtIso: new Date().toISOString(),
  dataset: { id: "extended-crypto-19-v2", sha256: datasetSha256, candles: rows.length, symbols: symbols.length },
  candidates,
  parameterStability
};
fs.mkdirSync(path.dirname(OUTPUT_PATH), { recursive: true });
fs.writeFileSync(OUTPUT_PATH, JSON.stringify(out, null, 2));
console.log(`Saved extended robustness results to ${OUTPUT_PATH}`);
for (const c of candidates) {
  const m20 = c.costSummary["cost-v2-20bps"];
  console.log(
    `  ${c.name}: rawN=${m20.trades}, Neff=${c.dependence.effectiveSampleSize}, PF=${m20.pf}, DD=${m20.maxDrawdownPct}%, OOS_PF=${c.oos20bps.pf}, WF90_pos=${c.rollingWf90.posPct}%, status=${c.qualification.status}`
  );
}
