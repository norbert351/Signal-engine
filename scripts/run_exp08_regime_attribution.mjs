import fs from "node:fs";
import { detectMarketRegimeV2 } from "../packages/core/dist/regime-engine-v2.js";
import { detectCausalRegimeTransitions } from "../packages/core/dist/regime-transition.js";
import { simulateTradeOutcome } from "../packages/core/dist/trade-outcome.js";
import { COST_MODELS } from "../packages/core/dist/cost-model.js";
import { assignCausalShockClusters, computeCausalShockFeatures } from "../packages/core/dist/crash-cluster.js";
import { simulateClusterAwarePortfolio } from "../packages/core/dist/cluster-risk-engine.js";
import { analyzeTradeDependence } from "../packages/core/dist/dependence-analysis.js";

const DATASET_PATH =
  "/home/deploy/.gemini/antigravity-cli/brain/9a3de71a-4dbc-400b-92c5-43953cbe9c3a/scratch/extended_crypto_19_dataset_v2.json";
const CANDIDATES_PATH =
  "/home/deploy/.gemini/antigravity-cli/brain/25402dcb-1514-43d8-a627-2b11510b600a/scratch/surviving_candidates.json";
const OUT_DIR = "/home/deploy/.gemini/antigravity-cli/brain/25402dcb-1514-43d8-a627-2b11510b600a/scratch";

const HOUR_MS = 3_600_000;
const rawCandles = JSON.parse(fs.readFileSync(DATASET_PATH, "utf-8"));
const mbVol01 = JSON.parse(fs.readFileSync(CANDIDATES_PATH, "utf-8")).find(
  (c) => c.hypothesisId === "MB-VOLATILITY-01" && c.variant === "1h_LONG"
);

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
for (const arr of bySymTf.values()) arr.sort((a, b) => a.openTime - b.openTime);

const btc1h = bySymTf.get("BTCUSDT:1h") ?? [];
const min1hTs = btc1h[0].openTime;
const max1hTs = btc1h[btc1h.length - 1].closeTime;
const spanMs = max1hTs - min1hTs;
const trainEndTs = min1hTs + Math.floor(spanMs * 0.5);
const valEndTs = min1hTs + Math.floor(spanMs * 0.75);

const trades = [];
const shockInputs = [];

for (let i = 0; i < mbVol01.signals.length; i++) {
  const s = mbVol01.signals[i];
  const candles = bySymTf.get(`${s.symbol}:1h`) ?? [];
  const ltfCandles = bySymTf.get(`${s.symbol}:15m`) ?? [];
  const subsequent = candles.filter((c) => c.openTime > s.evaluatedAt);
  const subLtf = ltfCandles.filter((c) => c.openTime > s.evaluatedAt && c.openTime <= s.evaluatedAt + 24 * HOUR_MS);
  if (subsequent.length === 0) continue;

  const outcome = simulateTradeOutcome({
    symbol: s.symbol,
    direction: s.direction,
    entry: s.entry,
    stopLoss: s.stopLoss,
    targets: [s.target],
    evaluatedAt: s.evaluatedAt,
    expiresAt: s.evaluatedAt + 24 * HOUR_MS,
    subsequentCandles: subsequent.slice(0, 36),
    lowerTimeframeCandles: subLtf,
    costModel: COST_MODELS["cost-v2-20bps"],
    expectedBarMs: HOUR_MS,
  });
  if (!outcome.valid || !outcome.resolved || outcome.ambiguous) continue;

  const causalHistory = candles.filter((c) => c.closeTime <= s.evaluatedAt).slice(-120);
  const regCurr = detectMarketRegimeV2({
    instrument: s.symbol,
    timeframe: "1h",
    candles: causalHistory,
    evaluationTimestamp: s.evaluatedAt,
  });
  const prevTs = causalHistory.length >= 4 ? causalHistory[causalHistory.length - 4].closeTime : s.evaluatedAt - 3 * HOUR_MS;
  const regPrev = detectMarketRegimeV2({
    instrument: s.symbol,
    timeframe: "1h",
    candles: causalHistory.filter((c) => c.closeTime <= prevTs),
    evaluationTimestamp: prevTs,
  });
  const transitions = detectCausalRegimeTransitions([regPrev, regCurr]);
  const transitionLabel = transitions[0]?.transitionLabel ?? "STEADY_STATE";

  const feat = computeCausalShockFeatures({
    symbol: s.symbol,
    timeframe: "1h",
    candles,
    btcCandles: btc1h,
    evaluationTimestamp: s.evaluatedAt,
  });

  const eventKey = `${s.symbol}:${s.timeframe}:${s.evaluatedAt}`;
  shockInputs.push({
    eventKey,
    symbol: s.symbol,
    timeframe: s.timeframe,
    direction: s.direction,
    evaluationTimestamp: s.evaluatedAt,
    atrPct: feat?.atrPct ?? 1.2,
    rangeAtrRatio: feat?.rangeAtrRatio ?? 2.2,
    threeBarReturnAtr: feat?.threeBarReturnAtr ?? -3.0,
    btcCorrelation60: feat?.btcCorrelation60 ?? 0.7,
    btcLedShock: feat?.btcLedShock ?? false,
  });

  const period = s.evaluatedAt <= trainEndTs ? "TRAIN" : s.evaluatedAt <= valEndTs ? "VALIDATION" : "UNTOUCHED_TEST";

  trades.push({
    id: `mb_vol01_${i}`,
    symbol: s.symbol,
    strategyKey: "MB-VOLATILITY-01:1h_LONG",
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
    eventKey,
    signalKey: `mb_vol01_${s.symbol}_${s.evaluatedAt}`,
    entryAtrPct: feat?.atrPct ?? 1.2,
    btcCorrelation: feat?.btcCorrelation60 ?? 0.7,
    btcLed: feat?.btcLedShock ?? false,
    trendState: regCurr.trendState,
    volatilityState: regCurr.volatilityState,
    structureState: regCurr.structureState,
    participationState: regCurr.participationState,
    transitionLabel,
    period,
  });
}

const { eventToClusterId, clusters } = assignCausalShockClusters({ events: shockInputs });
const clusterMap = new Map(clusters.map((c) => [c.clusterId, c]));
for (const t of trades) {
  const cid = eventToClusterId.get(t.eventKey) ?? t.eventKey;
  t.clusterId = cid;
  t.clusterSeverity = clusterMap.get(cid)?.severity ?? "LOW";
}
trades.sort((a, b) => a.entryTimestamp - b.entryTimestamp);

const exp08 = simulateClusterAwarePortfolio(trades, {
  initialCapital: 10000,
  baseRiskPerTradePct: 1.0,
  maxConcurrentPositions: 5,
  onePerSymbol: true,
  cooldownAfterConsecutiveLosses: 2,
  cooldownDurationMs: 12 * HOUR_MS,
  maxPerCluster: 2,
  clusterRiskBudgetR: 1.5,
  volatilitySizing: { enabled: true, baselineAtrPct: 1.0816, minScale: 0.35, maxScale: 1.0 },
});

function summarizeGroup(arr) {
  if (!arr.length) return { n: 0, wr: 0, pf: 0, avgNetR: 0, nEff: 0, ci95: [0, 0] };
  let gp = 0;
  let gl = 0;
  let wins = 0;
  for (const t of arr) {
    if (t.netR > 0) {
      gp += t.netR;
      wins++;
    } else {
      gl += Math.abs(t.netR);
    }
  }
  const pf = gl === 0 ? (gp > 0 ? 999 : 0) : Number((gp / gl).toFixed(4));
  const avgNetR = Number((arr.reduce((s, t) => s + t.netR, 0) / arr.length).toFixed(4));
  const dep = analyzeTradeDependence({
    trades: arr.map((t) => ({
      signalKey: t.signalKey,
      eventKey: t.eventKey,
      symbol: t.symbol,
      entryTimestamp: t.entryTimestamp,
      netR: t.netR,
    })),
    experimentsTested: 15,
  });
  return {
    n: arr.length,
    wr: Number(((wins / arr.length) * 100).toFixed(2)),
    pf,
    avgNetR,
    nEff: dep.effectiveSampleSize,
    clusters: dep.uniqueClusterCount,
    ci95: dep.clusterCi95,
  };
}

function groupBy(arr, keyFn) {
  const m = new Map();
  for (const item of arr) {
    const k = keyFn(item);
    if (!m.has(k)) m.set(k, []);
    m.get(k).push(item);
  }
  const out = {};
  for (const [k, v] of [...m.entries()].sort((a, b) => b[1].length - a[1].length)) {
    out[k] = summarizeGroup(v);
  }
  return out;
}

const accepted = exp08.acceptedTrades;
const report = {
  totalAccepted: accepted.length,
  byPeriod: groupBy(accepted, (t) => t.period),
  byTrendState: groupBy(accepted, (t) => t.trendState),
  byVolatilityState: groupBy(accepted, (t) => t.volatilityState),
  byStructureState: groupBy(accepted, (t) => t.structureState),
  byShockOrigin: groupBy(accepted, (t) => (t.btcLed ? "BTC_LED" : "NON_BTC_ALT")),
  byClusterSeverity: groupBy(accepted, (t) => t.clusterSeverity),
  byTransition: groupBy(accepted, (t) => t.transitionLabel),
  byVolTrendInteraction: groupBy(accepted, (t) => `${t.volatilityState}+${t.trendState}`),
};

fs.writeFileSync(`${OUT_DIR}/exp08_regime_attribution.json`, JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
