import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {
  ALPHA_STRATEGY_SPECS,
  buildCausal4hCandles,
  evaluateMultiStrategyAlphaAtBar
} from "../packages/core/dist/multi-strategy-alpha.js";
import { COST_MODELS } from "../packages/core/dist/cost-model.js";
import { simulateTradeOutcome } from "../packages/core/dist/trade-outcome.js";
import { assignCausalShockClusters, computeCausalShockFeatures } from "../packages/core/dist/crash-cluster.js";
import { simulateClusterAwarePortfolio } from "../packages/core/dist/cluster-risk-engine.js";
import { analyzeTradeDependence } from "../packages/core/dist/dependence-analysis.js";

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

const strategyIds = Object.keys(ALPHA_STRATEGY_SPECS);
const signalsByStrategy = new Map(strategyIds.map((id) => [id, []]));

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

    const results = evaluateMultiStrategyAlphaAtBar({
      symbol: sym,
      candles1h: slice1h,
      candles4h: slice4h
    });

    for (const r of results) {
      if (!r.signal) continue;
      const spec = ALPHA_STRATEGY_SPECS[r.strategyId];
      const subsequent = c1h.slice(idx + 1, idx + spec.maxHoldBars + 12);
      const subLtf = c15m.filter((b) => b.openTime > curr.closeTime && b.openTime <= curr.closeTime + spec.maxHoldBars * HOUR_MS);
      if (subsequent.length === 0) continue;

      const out20 = simulateTradeOutcome({
        symbol: sym,
        direction: r.signal.direction,
        entry: r.signal.entryPrice,
        stopLoss: r.signal.stopLossPrice,
        targets: r.signal.targets,
        evaluatedAt: curr.closeTime,
        expiresAt: curr.closeTime + spec.maxHoldBars * HOUR_MS,
        subsequentCandles: subsequent,
        lowerTimeframeCandles: subLtf,
        costModel: COST_MODELS["cost-v2-20bps"],
        expectedBarMs: HOUR_MS
      });
      const out0 = simulateTradeOutcome({
        symbol: sym,
        direction: r.signal.direction,
        entry: r.signal.entryPrice,
        stopLoss: r.signal.stopLossPrice,
        targets: r.signal.targets,
        evaluatedAt: curr.closeTime,
        expiresAt: curr.closeTime + spec.maxHoldBars * HOUR_MS,
        subsequentCandles: subsequent,
        lowerTimeframeCandles: subLtf,
        costModel: COST_MODELS["cost-v0-zero"],
        expectedBarMs: HOUR_MS
      });

      // Counterfactual targets: 1.5R and 2.5R at 20bps
      const risk = Math.abs(r.signal.entryPrice - r.signal.stopLossPrice);
      const t15 = r.signal.direction === "LONG" ? r.signal.entryPrice + 1.5 * risk : r.signal.entryPrice - 1.5 * risk;
      const t25 = r.signal.direction === "LONG" ? r.signal.entryPrice + 2.5 * risk : r.signal.entryPrice - 2.5 * risk;
      const out15R = simulateTradeOutcome({
        symbol: sym,
        direction: r.signal.direction,
        entry: r.signal.entryPrice,
        stopLoss: r.signal.stopLossPrice,
        targets: [t15],
        evaluatedAt: curr.closeTime,
        expiresAt: curr.closeTime + spec.maxHoldBars * HOUR_MS,
        subsequentCandles: subsequent,
        lowerTimeframeCandles: subLtf,
        costModel: COST_MODELS["cost-v2-20bps"],
        expectedBarMs: HOUR_MS
      });
      const out25R = simulateTradeOutcome({
        symbol: sym,
        direction: r.signal.direction,
        entry: r.signal.entryPrice,
        stopLoss: r.signal.stopLossPrice,
        targets: [t25],
        evaluatedAt: curr.closeTime,
        expiresAt: curr.closeTime + spec.maxHoldBars * HOUR_MS,
        subsequentCandles: subsequent,
        lowerTimeframeCandles: subLtf,
        costModel: COST_MODELS["cost-v2-20bps"],
        expectedBarMs: HOUR_MS
      });

      // Compute time-to-MFE and time-to-MAE on 1h subsequent bars up to exitTimestamp
      let timeToMfeH = 0;
      let timeToMaeH = 0;
      if (out20.resolved && out20.exitTimestamp) {
        let bestFav = -Infinity;
        let worstAdv = Infinity;
        for (const bar of subsequent) {
          if (bar.openTime > out20.exitTimestamp) break;
          const h = Math.max(0, (bar.closeTime - curr.closeTime) / HOUR_MS);
          const fav = r.signal.direction === "LONG" ? (bar.high - r.signal.entryPrice) / risk : (r.signal.entryPrice - bar.low) / risk;
          const adv = r.signal.direction === "LONG" ? (bar.low - r.signal.entryPrice) / risk : (r.signal.entryPrice - bar.high) / risk;
          if (fav > bestFav) { bestFav = fav; timeToMfeH = h; }
          if (adv < worstAdv) { worstAdv = adv; timeToMaeH = h; }
        }
      }

      const shockFeat = computeCausalShockFeatures({
        symbol: sym,
        timeframe: "1h",
        candles: slice1h,
        btcCandles: btc1h.filter((b) => b.closeTime <= curr.closeTime).slice(-120),
        evaluationTimestamp: curr.closeTime
      });

      const period = curr.closeTime <= inSampleEndTs ? "IN_SAMPLE" : curr.closeTime <= valEndTs ? "VALIDATION" : "UNTOUCHED_OOS";
      signalsByStrategy.get(r.strategyId).push({
        signal: r.signal,
        period,
        out20,
        out0,
        out15R,
        out25R,
        timeToMfeH,
        timeToMaeH,
        shockFeat: shockFeat ?? {
          eventKey: r.signal.eventKey,
          symbol: sym,
          timeframe: "1h",
          direction: r.signal.direction,
          evaluationTimestamp: curr.closeTime,
          atrPct: r.signal.entryAtrPct,
          rangeAtrRatio: 1.0,
          threeBarReturnAtr: 0,
          btcCorrelation60: 0.7,
          btcLedShock: false
        }
      });
    }
  }
}

function mean(arr) {
  return arr.length ? Number((arr.reduce((a, b) => a + b, 0) / arr.length).toFixed(4)) : 0;
}

function summarize(arr) {
  if (!arr.length) return { trades: 0, winRatePct: 0, pf: 0, avgNetR: 0, avgGrossR: 0, avgCostR: 0 };
  let gp = 0; let gl = 0; let wins = 0;
  for (const t of arr) {
    if (t.netR > 0) { gp += t.netR; wins += 1; } else { gl += Math.abs(t.netR); }
  }
  return {
    trades: arr.length,
    winRatePct: Number(((wins / arr.length) * 100).toFixed(2)),
    pf: gl === 0 ? (gp > 0 ? 999 : 0) : Number((gp / gl).toFixed(4)),
    avgNetR: mean(arr.map((t) => t.netR)),
    avgGrossR: mean(arr.map((t) => t.realizedR)),
    avgCostR: mean(arr.map((t) => t.realizedR - t.netR))
  };
}

const portfolioCfg = {
  initialCapital: 10000,
  baseRiskPerTradePct: 1.0,
  maxConcurrentPositions: 5,
  onePerSymbol: true,
  cooldownAfterConsecutiveLosses: 2,
  cooldownDurationMs: 12 * HOUR_MS,
  maxPerCluster: 2,
  clusterRiskBudgetR: 1.5,
  volatilitySizing: { enabled: true, baselineAtrPct: 1.0, minScale: 0.35, maxScale: 1.0 }
};

const diagnosis = {};
const acceptedKeysByStrategy = {};

for (const id of strategyIds) {
  const items = signalsByStrategy.get(id);
  const { eventToClusterId, clusters } = assignCausalShockClusters({ events: items.map((x) => x.shockFeat) });
  const clusterMap = new Map(clusters.map((c) => [c.clusterId, c]));

  const buildTrades = (outField) => {
    const outTrades = [];
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const out = it[outField];
      if (!out.valid || !out.resolved || out.ambiguous) continue;
      const cid = eventToClusterId.get(it.signal.eventKey) ?? it.signal.eventKey;
      outTrades.push({
        id: `${id}_${i}`,
        symbol: it.signal.symbol,
        strategyKey: id,
        timeframe: "1h",
        direction: it.signal.direction,
        entryTimestamp: out.entryTimestamp,
        exitTimestamp: out.exitTimestamp ?? out.entryTimestamp + HOUR_MS,
        grossReturnPct: out.grossReturnPct,
        netReturnPct: out.netReturnPct,
        realizedR: out.realizedR,
        netR: out.netR,
        resolved: out.resolved,
        ambiguous: out.ambiguous,
        maeR: out.maeR ?? 0,
        mfeR: out.mfeR ?? 0,
        holdingHours: out.holdingHours ?? 0,
        exitReason: out.exitReason ?? "UNKNOWN",
        timeToMfeH: it.timeToMfeH,
        timeToMaeH: it.timeToMaeH,
        eventKey: it.signal.eventKey,
        signalKey: it.signal.signalKey,
        clusterId: cid,
        clusterSeverity: clusterMap.get(cid)?.severity ?? "LOW",
        entryAtrPct: it.signal.entryAtrPct,
        btcCorrelation: it.shockFeat.btcCorrelation60,
        btcLed: it.shockFeat.btcLedShock,
        period: it.period,
        trendState: it.signal.regime.trendState,
        volatilityState: it.signal.regime.volatilityState,
        participationState: it.signal.regime.participationState,
        htfBias: it.signal.higherTimeframeContext.trendBias,
        conditionsSatisfied: it.signal.conditionsSatisfied
      });
    }
    return outTrades;
  };

  const sim20 = simulateClusterAwarePortfolio(buildTrades("out20"), portfolioCfg);
  const sim0 = simulateClusterAwarePortfolio(buildTrades("out0"), portfolioCfg);
  const sim15R = simulateClusterAwarePortfolio(buildTrades("out15R"), portfolioCfg);
  const sim25R = simulateClusterAwarePortfolio(buildTrades("out25R"), portfolioCfg);

  const acc = sim20.acceptedTrades;
  const oosAcc = acc.filter((t) => t.period === "UNTOUCHED_OOS");
  const dep = analyzeTradeDependence({
    trades: acc.map((t) => ({ signalKey: t.signalKey, eventKey: t.eventKey, symbol: t.symbol, entryTimestamp: t.entryTimestamp, netR: t.netR })),
    experimentsTested: 5
  });

  acceptedKeysByStrategy[id] = new Set(acc.map((t) => `${t.symbol}|${t.entryTimestamp}|${t.direction}`));

  const winners = acc.filter((t) => t.netR > 0);
  const losers = acc.filter((t) => t.netR <= 0);
  const stopExits = acc.filter((t) => String(t.exitReason).includes("STOP"));
  const targetExits = acc.filter((t) => String(t.exitReason).includes("TARGET"));
  const expiryExits = acc.filter((t) => String(t.exitReason).includes("EXPIRE") || String(t.exitReason).includes("TIMEOUT"));

  const totalGrossLoss = acc.reduce((s, t) => s + t.realizedR, 0);
  const totalNetLoss = acc.reduce((s, t) => s + t.netR, 0);
  const totalCostDrag = totalGrossLoss - totalNetLoss;

  // Diagnostic-only (IN_SAMPLE + VALIDATION) counterfactuals
  const devAcc = acc.filter((t) => t.period !== "UNTOUCHED_OOS");
  const dev0 = sim0.acceptedTrades.filter((t) => t.period !== "UNTOUCHED_OOS");
  const dev15R = sim15R.acceptedTrades.filter((t) => t.period !== "UNTOUCHED_OOS");
  const dev25R = sim25R.acceptedTrades.filter((t) => t.period !== "UNTOUCHED_OOS");

  diagnosis[id] = {
    reproduction20bps: {
      accepted: acc.length,
      overallPf: sim20.individualTradeR.profitFactor,
      oosPf: summarize(oosAcc).pf,
      nEff: dep.effectiveSampleSize,
      compoundedReturnPct: sim20.sizedPortfolio.compoundedReturnPct,
      finalEquity: sim20.sizedPortfolio.finalEquity,
      maxDrawdownPct: sim20.drawdown.maxDrawdownPct,
      longestLosingStreak: sim20.drawdown.longestLosingStreak
    },
    lifecycleMetrics: {
      winRatePct: sim20.individualTradeR.winRatePct,
      grossExpectancyR: mean(acc.map((t) => t.realizedR)),
      netExpectancyR: mean(acc.map((t) => t.netR)),
      costDragPerTradeR: Number((mean(acc.map((t) => t.realizedR)) - mean(acc.map((t) => t.netR))).toFixed(4)),
      costShareOfNetLossPct: totalNetLoss < 0 ? Number(((totalCostDrag / Math.abs(totalNetLoss)) * 100).toFixed(2)) : 0,
      avgWinnerNetR: mean(winners.map((t) => t.netR)),
      avgLoserNetR: mean(losers.map((t) => t.netR)),
      meanMaeR: mean(acc.map((t) => t.maeR)),
      meanMfeR: mean(acc.map((t) => t.mfeR)),
      meanHoldingHours: mean(acc.map((t) => t.holdingHours)),
      meanTimeToMaeH: mean(acc.map((t) => t.timeToMaeH)),
      meanTimeToMfeH: mean(acc.map((t) => t.timeToMfeH)),
      stopLossPct: Number(((stopExits.length / acc.length) * 100).toFixed(2)),
      targetPct: Number(((targetExits.length / acc.length) * 100).toFixed(2)),
      expiryPct: Number(((expiryExits.length / acc.length) * 100).toFixed(2))
    },
    zeroCostBaseline: {
      overallPf: sim0.individualTradeR.profitFactor,
      avgGrossR: mean(sim0.acceptedTrades.map((t) => t.netR)),
      compoundedReturnPct: sim0.sizedPortfolio.compoundedReturnPct,
      maxDrawdownPct: sim0.drawdown.maxDrawdownPct
    },
    slices20bps: {
      long: summarize(acc.filter((t) => t.direction === "LONG")),
      short: summarize(acc.filter((t) => t.direction === "SHORT")),
      btcLed: summarize(acc.filter((t) => t.btcLed)),
      nonBtcAlt: summarize(acc.filter((t) => !t.btcLed)),
      highOrExtremeVol: summarize(acc.filter((t) => t.volatilityState === "HIGH" || t.volatilityState === "EXTREME")),
      normalOrLowVol: summarize(acc.filter((t) => t.volatilityState === "NORMAL" || t.volatilityState === "LOW")),
      ranging: summarize(acc.filter((t) => t.trendState === "RANGING")),
      trending: summarize(acc.filter((t) => t.trendState !== "RANGING" && t.trendState !== "TRANSITIONING")),
      highParticipation: summarize(acc.filter((t) => t.participationState === "HIGH" || t.participationState === "EXPANSION")),
      lowOrNormalParticipation: summarize(acc.filter((t) => t.participationState !== "HIGH" && t.participationState !== "EXPANSION"))
    },
    counterfactualsInSampleVal: {
      baseline20bps: summarize(devAcc),
      zeroCost: summarize(dev0),
      target15R: summarize(dev15R),
      target25R: summarize(dev25R),
      shortOnly: summarize(devAcc.filter((t) => t.direction === "SHORT")),
      longOnly: summarize(devAcc.filter((t) => t.direction === "LONG")),
      nonHighVolOnly: summarize(devAcc.filter((t) => t.volatilityState === "NORMAL" || t.volatilityState === "LOW")),
      btcLedExcluded: summarize(devAcc.filter((t) => !t.btcLed))
    }
  };
}

// Cross-strategy overlap matrix (exact symbol|entryTimestamp|direction)
const overlapMatrix = {};
for (const a of strategyIds) {
  overlapMatrix[a] = {};
  for (const b of strategyIds) {
    let shared = 0;
    for (const k of acceptedKeysByStrategy[a]) {
      if (acceptedKeysByStrategy[b].has(k)) shared += 1;
    }
    overlapMatrix[a][b] = shared;
  }
}

const fullOut = { datasetSha256, diagnosis, overlapMatrix };
fs.writeFileSync(path.join(OUT_DIR, "diagnosis_report.json"), JSON.stringify(fullOut, null, 2));
console.log(JSON.stringify(fullOut, null, 2));
