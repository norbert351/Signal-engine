#!/usr/bin/env node
import fs from "node:fs";
import {
  CORE_STRATEGY_REGISTRY,
  COST_MODELS,
  evaluateStrategyWithIntegrity,
  InMemoryEventDeduplicationStore,
  simulateChronologicalPortfolio,
  simulateTradeOutcome,
  StrategyEvaluationRegistry
} from "../packages/core/dist/index.js";

const DATASET_PATH = "/home/deploy/.gemini/antigravity-cli/brain/9a3de71a-4dbc-400b-92c5-43953cbe9c3a/scratch/extended_crypto_19_dataset_v2.json";
const OUT_PATH = "/home/deploy/.gemini/antigravity-cli/brain/9a3de71a-4dbc-400b-92c5-43953cbe9c3a/scratch/ema_param_stability.json";
const rows = JSON.parse(fs.readFileSync(DATASET_PATH, "utf8"));

const byPair = new Map();
const symbolsSet = new Set();
for (const r of rows) {
  symbolsSet.add(r.symbol);
  const k = `${r.symbol}|${r.timeframe}`;
  if (!byPair.has(k)) byPair.set(k, []);
  byPair.get(k).push({ openTime: Number(r.open_ms), closeTime: Number(r.close_ms), open: Number(r.open), high: Number(r.high), low: Number(r.low), close: Number(r.close), volume: Number(r.volume ?? 0), complete: true });
}
for (const arr of byPair.values()) arr.sort((a, b) => a.openTime - b.openTime);
const symbols = [...symbolsSet].sort();

const neighbors = [
  { label: "ema_15_40_stop_1.5", params: { emaFast: 15, emaSlow: 40, stopAtrMultiple: 1.5 } },
  { label: "ema_20_50_stop_1.25", params: { emaFast: 20, emaSlow: 50, stopAtrMultiple: 1.25 } },
  { label: "ema_20_50_stop_1.5_BASE", params: { emaFast: 20, emaSlow: 50, stopAtrMultiple: 1.5 } },
  { label: "ema_20_50_stop_1.75", params: { emaFast: 20, emaSlow: 50, stopAtrMultiple: 1.75 } },
  { label: "ema_25_60_stop_1.5", params: { emaFast: 25, emaSlow: 60, stopAtrMultiple: 1.5 } }
];

const results = [];
for (const nb of neighbors) {
  const registry = new StrategyEvaluationRegistry(CORE_STRATEGY_REGISTRY);
  const dedupeStore = new InMemoryEventDeduplicationStore();
  const prior = [];
  const trades = [];
  for (const symbol of symbols) {
    const m15 = byPair.get(`${symbol}|15m`) ?? [];
    const h1 = byPair.get(`${symbol}|1h`) ?? [];
    const h4 = byPair.get(`${symbol}|4h`) ?? [];
    const d1 = byPair.get(`${symbol}|1d`) ?? [];
    for (let i = 100; i < h1.length - 49; i++) {
      const win = h1.slice(Math.max(0, i - 199), i + 1);
      const last = win[win.length - 1];
      const trendWin = h4.filter((c) => c.closeTime <= last.closeTime).slice(-120);
      if (trendWin.length < 62) continue;
      const res = evaluateStrategyWithIntegrity({
        symbol, provider: "binance_usdm", market: "crypto_perpetual", timeframe: "1h", confirmationTimeframe: "4h",
        entryCandles: win, trendCandles: trendWin, higherTimeframeCandles: { "1d": d1, "4h": h4, "1h": h1, "15m": m15 },
        strategyId: "ema-trend-pullback", strategyConfig: nb.params, registry, dedupeStore,
        priorSignals: prior.filter((p) => p.instrument === symbol && last.closeTime < p.resolvedAt).map((p) => ({ ...p, isActive: true })),
        allowShadowWhenDisabled: true, instrumentAvailable: true, dataQualityState: "HEALTHY"
      });
      if (res.status === "NO_SETUP" || res.status === "REJECTED" || !res.strategyResult || !res.candidate || !res.signalKey) continue;
      const sub = h1.slice(i + 1, i + 50);
      const ltfSub = m15.filter((c) => c.openTime > last.closeTime && c.closeTime <= last.closeTime + 48 * 3_600_000);
      const out = simulateTradeOutcome({
        symbol, direction: res.strategyResult.direction, entry: res.candidate.entry, stopLoss: res.candidate.stopLoss, targets: res.candidate.targets,
        evaluatedAt: last.closeTime, expiresAt: last.closeTime + 48 * 3_600_000, subsequentCandles: sub, lowerTimeframeCandles: ltfSub,
        costModel: COST_MODELS["cost-v2-20bps"], expectedBarMs: 3_600_000
      });
      prior.push({ signalKey: res.signalKey, eventKey: res.canonicalEvent.eventKey, instrument: symbol, strategyKey: "ema-trend-pullback", timeframe: "1h", direction: res.strategyResult.direction, evaluatedAt: last.closeTime, resolvedAt: out.exitTimestamp ?? last.closeTime + 48 * 3_600_000 });
      if (out.resolved && !out.ambiguous) {
        trades.push({ id: res.signalKey, symbol, strategyKey: "ema-trend-pullback", timeframe: "1h", direction: res.strategyResult.direction, entryTimestamp: last.closeTime, exitTimestamp: out.exitTimestamp, grossReturnPct: out.grossReturnPct, netReturnPct: out.netReturnPct, realizedR: out.realizedR, netR: out.netR, resolved: true, ambiguous: false });
      }
    }
  }
  const pAll = simulateChronologicalPortfolio(trades, { initialCapital: 10000, riskPerTradePct: 1, maxConcurrentPositions: null, onePerSymbol: false });
  const pShort = simulateChronologicalPortfolio(trades.filter((t) => t.direction === "SHORT"), { initialCapital: 10000, riskPerTradePct: 1, maxConcurrentPositions: null, onePerSymbol: false });
  results.push({ label: nb.label, allTrades: pAll.acceptedPositions, allPf: pAll.individualTradeR.profitFactor, allDd: pAll.drawdown.maxDrawdownPct, shortTrades: pShort.acceptedPositions, shortPf: pShort.individualTradeR.profitFactor, shortDd: pShort.drawdown.maxDrawdownPct });
  console.log(nb.label, results.at(-1));
}
fs.writeFileSync(OUT_PATH, JSON.stringify(results, null, 2));
