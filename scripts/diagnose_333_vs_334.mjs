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
import { detectMarketRegimeV2 } from "../packages/core/dist/regime-engine-v2.js";

const DATASET_PATH =
  "/home/deploy/.gemini/antigravity-cli/brain/9a3de71a-4dbc-400b-92c5-43953cbe9c3a/scratch/extended_crypto_19_dataset_v2.json";
const OUT_DIR = path.resolve("artifacts/htf-a2-final-verification");
fs.mkdirSync(OUT_DIR, { recursive: true });

const ACTIVE_SYMBOLS = [
  "ADAUSDT", "APTUSDT", "ARBUSDT", "AVAXUSDT", "BCHUSDT",
  "BNBUSDT", "BTCUSDT", "DOGEUSDT", "DOTUSDT", "ETHUSDT",
  "LINKUSDT", "LTCUSDT", "NEARUSDT", "OPUSDT", "SOLUSDT",
  "SUIUSDT", "TRXUSDT", "UNIUSDT", "XRPUSDT"
];
const HOUR_MS = 3_600_000;
const R6_CFG = {
  initialCapital: 10000,
  baseRiskPerTradePct: 1.0,
  maxConcurrentPositions: 5,
  onePerSymbol: true,
  cooldownAfterConsecutiveLosses: 1,
  cooldownDurationMs: 48 * HOUR_MS,
  maxPerCluster: 2,
  clusterRiskBudgetR: 1.5,
  volatilitySizing: { enabled: true, baselineAtrPct: 2.0, minScale: 0.35, maxScale: 1.0 },
  correlationExposure: { enabled: true, minCorrThreshold: 0.7 }
};

const rawCandles = JSON.parse(fs.readFileSync(DATASET_PATH, "utf-8"));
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
const maxTs = btc1h[btc1h.length - 1].closeTime;

const itemsCanonical = []; // htf-alpha-engine.ts (no !btcLedShock)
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
      intelligenceOptions: {
        enableStructureFilter: true,
        enableMtfFilter: true,
        enableCrossMarketFilter: true,
        minStopDistancePct: 1.5,
        candles1h: slice1h,
        btcCandles4h: btc4hSlice
      }
    }).filter((s) => s.hypothesisId === "HTF-A2-TREND-PULLBACK-SHORT");

    if (sigs.length === 0) continue;
    const subsequent1h = c1h.slice(ptr1h, ptr1h + 160);
    if (subsequent1h.length === 0) continue;

    const shockFeat = computeCausalShockFeatures({
      symbol: sym, timeframe: "4h", candles: slice4h, btcCandles: btc4hSlice, evaluationTimestamp: curr4h.closeTime
    });
    const btcRegime4h = detectMarketRegimeV2({
      instrument: "BTCUSDT", timeframe: "4h", candles: btc4hSlice, evaluationTimestamp: curr4h.closeTime
    });

    for (const s of sigs) {
      const spec = HTF_HYPOTHESIS_SPECS[s.hypothesisId];
      const out = simulateTradeOutcome({
        symbol: sym, direction: s.direction, entry: s.entryPrice, stopLoss: s.stopLossPrice, targets: s.targets,
        evaluatedAt: curr4h.closeTime, expiresAt: curr4h.closeTime + spec.maxHoldHours * HOUR_MS,
        subsequentCandles: subsequent1h, costModel: COST_MODELS["cost-v2-20bps"], expectedBarMs: HOUR_MS
      });
      itemsCanonical.push({
        signal: s,
        outcome: out,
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

const itemsStageB = itemsCanonical.filter((it) => !it.shockFeat.btcLedShock);
const diffRaw = itemsCanonical.filter((it) => it.shockFeat.btcLedShock);

function simSet(items) {
  const { eventToClusterId, clusters } = assignCausalShockClusters({ events: items.map((x) => x.shockFeat) });
  const clusterMap = new Map(clusters.map((c) => [c.clusterId, c]));
  const trades = [];
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    const out = it.outcome;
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
      btcLed: it.shockFeat.btcLedShock
    });
  }
  return simulateClusterAwarePortfolio(trades, R6_CFG);
}

const sim334 = simSet(itemsCanonical);
const sim333 = simSet(itemsStageB);

const keys334 = new Set(sim334.acceptedTrades.map((t) => t.signalKey));
const keys333 = new Set(sim333.acceptedTrades.map((t) => t.signalKey));

const onlyIn334 = sim334.acceptedTrades.filter((t) => !keys333.has(t.signalKey));
const onlyIn333 = sim333.acceptedTrades.filter((t) => !keys334.has(t.signalKey));

const diag = {
  rawCountCanonical: itemsCanonical.length,
  rawCountStageBNoBtcLed: itemsStageB.length,
  rawDiffSignals: diffRaw.map((d) => ({
    symbol: d.signal.symbol,
    closeTimeIso: new Date(d.signal.evaluationTimestamp).toISOString(),
    eventKey: d.signal.eventKey,
    signalKey: d.signal.signalKey,
    btcLedShock: d.shockFeat.btcLedShock,
    btcRegime4hTrend: d.btcRegime4h.trendState,
    outcomeStatus: d.outcome.status,
    netR: d.outcome.netR
  })),
  accepted334Count: sim334.acceptedTrades.length,
  accepted333Count: sim333.acceptedTrades.length,
  acceptedOnlyIn334: onlyIn334.map((t) => ({
    symbol: t.symbol,
    entryIso: new Date(t.entryTimestamp).toISOString(),
    exitIso: new Date(t.exitTimestamp).toISOString(),
    eventKey: t.eventKey,
    signalKey: t.signalKey,
    btcLed: t.btcLed,
    netR: t.netR
  })),
  acceptedOnlyIn333: onlyIn333.map((t) => ({
    symbol: t.symbol,
    entryIso: new Date(t.entryTimestamp).toISOString(),
    exitIso: new Date(t.exitTimestamp).toISOString(),
    eventKey: t.eventKey,
    signalKey: t.signalKey,
    btcLed: t.btcLed,
    netR: t.netR
  }))
};

fs.writeFileSync(path.join(OUT_DIR, "parity_333_vs_334_diagnosis.json"), JSON.stringify(diag, null, 2));
console.log(JSON.stringify(diag, null, 2));
