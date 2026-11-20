#!/usr/bin/env node
/**
 * Stages 1-5: Baseline Reproduction, Deep Market-Structure Drawdown Root-Cause Analysis,
 * Concurrency Scenarios (Unlimited..1 + 1-per-symbol), Correlation & Stop Clustering,
 * Directional Analysis, Entry/Exit Diagnostics, and Controlled Intelligence Ablation.
 */
import fs from "node:fs";
import crypto from "node:crypto";
import path from "node:path";

import {
  analyzeMarketStructure,
  analyzeMultiTimeframe,
  assessSignalRisk,
  detectMarketRegime,
  evaluateShadowLifecycle,
  evaluateStrategy
} from "../packages/core/dist/index.js";

const DATASET_PATH =
  process.argv[2] ??
  "/home/deploy/.gemini/antigravity-cli/brain/b1fdd4ea-f228-4956-95ff-dd558c6baf2b/scratch/full_crypto_19_dataset.json";
const OUTPUT_PATH =
  process.argv[3] ??
  "/home/deploy/.gemini/antigravity-cli/brain/6c371786-01c5-4721-8577-077e73f7c762/scratch/drawdown_root_cause_results.json";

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
const btcH4 = byPair.get("BTCUSDT|4h") ?? [];

const TF_PLANS = [
  { tf: "1h", trendTf: "4h", ltf: "15m", expiryMs: 48 * 3_600_000, subBars: 49 },
  { tf: "4h", trendTf: "1d", ltf: "1h", expiryMs: 96 * 3_600_000, subBars: 25 }
];

const mscTrades = [];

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

      const res = evaluateStrategy("market-structure-continuation", {
        symbol: sym,
        timeframe: plan.tf,
        entryCandles: entryWin,
        trendCandles: trendWin
      });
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

      const struct = analyzeMarketStructure(entryWin.slice(-80), 2, 2);
      const bos = struct.events.filter((e) => e.type === (res.direction === "LONG" ? "BOS_UP" : "BOS_DOWN")).at(-1);
      const barsSinceBreak = bos ? entryWin.slice(-80).length - 1 - bos.index : -1;
      const bosKey = bos ? `${sym}|${plan.tf}|${bos.type}|${bos.time}` : `${sym}|${plan.tf}|${sigTime}`;

      const regime = detectMarketRegime(entryWin.slice(-100));
      const mtf = analyzeMultiTimeframe({
        symbol: sym,
        snapshotTimestamp: sigTime,
        candlesByTimeframe: { "1d": d1, "4h": h4, "1h": h1 }
      });
      const btcSlice = btcH4.filter((b) => b.closeTime <= sigTime).slice(-100);
      const btcRegime = detectMarketRegime(btcSlice);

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
      if (!outcome.resolved || outcome.ambiguous) continue;

      const dirBias = res.direction === "LONG" ? "BULLISH" : "BEARISH";
      mscTrades.push({
        symbol: sym,
        timeframe: plan.tf,
        direction: res.direction,
        entryTime: sigTime,
        exitTime: outcome.exitTime ?? sigTime,
        isOos: sigTime >= splitCut,
        fold: Math.min(3, Math.floor(((i - 100) / Math.max(1, entrySeries.length - 100 - plan.subBars)) * 4)),
        stopDistPct: riskCheck.stopDistancePct,
        netReturnPct: outcome.netReturnPct ?? 0,
        holdingHours: outcome.holdingHours,
        maePct: outcome.maePct,
        mfePct: outcome.mfePct,
        status: outcome.status,
        barsSinceBreak,
        bosKey,
        regime: regime.regime,
        volatilityState: regime.volatilityState,
        regimeOk: regime.directionalBias === dirBias,
        mtfOk: mtf.structuralAlignment === "STRONG_ALIGNMENT" || mtf.structuralAlignment === "PARTIAL_ALIGNMENT",
        structOk: struct.trend === (res.direction === "LONG" ? "up" : "down"),
        volOk: regime.volatilityState !== "CONTRACTION",
        xmkOk: btcRegime.directionalBias === "NEUTRAL" || btcRegime.directionalBias === dirBias
      });
    }
  }
}

function simulatePortfolio(trades, { maxTotal = Infinity, maxPerSymbol = Infinity, dedupeBos = false } = {}) {
  const ordered = [...trades].sort((a, b) => a.entryTime - b.entryTime);
  const open = [];
  const seenBos = new Set();
  const accepted = [];
  let maxConcurrency = 0;
  let concurrencySum = 0;

  for (const t of ordered) {
    for (let j = open.length - 1; j >= 0; j--) {
      if (open[j].exitTime <= t.entryTime) open.splice(j, 1);
    }
    if (dedupeBos && seenBos.has(t.bosKey)) continue;
    if (open.length >= maxTotal) continue;
    const symOpen = open.filter((o) => o.symbol === t.symbol).length;
    if (symOpen >= maxPerSymbol) continue;

    if (dedupeBos) seenBos.add(t.bosKey);
    open.push(t);
    accepted.push(t);
    if (open.length > maxConcurrency) maxConcurrency = open.length;
    concurrencySum += open.length;
  }

  let eq = 1.0;
  let peak = 1.0;
  let maxDd = 0;
  let wins = 0;
  let grossWin = 0;
  let grossLoss = 0;
  let rSum = 0;
  let streak = 0;
  let maxStreak = 0;

  for (const t of accepted) {
    const r = t.netReturnPct / Math.max(0.2, t.stopDistPct);
    const pnl = 0.01 * r;
    rSum += r;
    if (t.netReturnPct > 0) {
      wins += 1;
      grossWin += pnl;
      streak = 0;
    } else {
      grossLoss += Math.abs(pnl);
      streak += 1;
      if (streak > maxStreak) maxStreak = streak;
    }
    eq *= 1 + pnl;
    if (eq > peak) peak = eq;
    const dd = peak > 0 ? ((peak - eq) / peak) * 100 : 0;
    if (dd > maxDd) maxDd = dd;
  }

  const n = accepted.length;
  const oos = accepted.filter((t) => t.isOos);
  let oosWin = 0;
  let oosLoss = 0;
  for (const t of oos) {
    const r = t.netReturnPct / Math.max(0.2, t.stopDistPct);
    if (r > 0) oosWin += r;
    else oosLoss += Math.abs(r);
  }
  const folds = [0, 1, 2, 3].map((f) => {
    const ft = accepted.filter((t) => t.fold === f);
    const fr = ft.reduce((s, t) => s + t.netReturnPct / Math.max(0.2, t.stopDistPct), 0);
    return ft.length > 0 && fr > 0;
  });

  return {
    trades: n,
    rejectedByCap: ordered.length - n,
    winRate: n ? Number((wins / n).toFixed(4)) : 0,
    avgNetR: n ? Number((rSum / n).toFixed(4)) : 0,
    profitFactor: grossLoss > 0 ? Number((grossWin / grossLoss).toFixed(4)) : 0,
    compReturnPct: Number(((eq - 1) * 100).toFixed(2)),
    maxDrawdownPct: Number(maxDd.toFixed(2)),
    maxConsecLosses: maxStreak,
    maxConcurrency,
    avgConcurrency: n ? Number((concurrencySum / n).toFixed(2)) : 0,
    oosTrades: oos.length,
    oosPf: oosLoss > 0 ? Number((oosWin / oosLoss).toFixed(4)) : 0,
    wfPass: folds.filter(Boolean).length
  };
}

const concurrencyScenarios = {
  unlimited: simulatePortfolio(mscTrades, { maxTotal: Infinity }),
  cap10: simulatePortfolio(mscTrades, { maxTotal: 10 }),
  cap7: simulatePortfolio(mscTrades, { maxTotal: 7 }),
  cap5: simulatePortfolio(mscTrades, { maxTotal: 5 }),
  cap3: simulatePortfolio(mscTrades, { maxTotal: 3 }),
  cap2: simulatePortfolio(mscTrades, { maxTotal: 2 }),
  cap1: simulatePortfolio(mscTrades, { maxTotal: 1 }),
  onePerSymbol: simulatePortfolio(mscTrades, { maxPerSymbol: 1 }),
  dedupeBosOnly: simulatePortfolio(mscTrades, { dedupeBos: true }),
  dedupeBosAndOnePerSymbol: simulatePortfolio(mscTrades, { dedupeBos: true, maxPerSymbol: 1 }),
  dedupeBosOnePerSymCap3: simulatePortfolio(mscTrades, { dedupeBos: true, maxPerSymbol: 1, maxTotal: 3 })
};

// Stop-loss clustering
const stops = mscTrades.filter((t) => t.status === "STOP_LOSS_HIT").sort((a, b) => a.exitTime - b.exitTime);
let within1h = 0;
let within4h = 0;
let within24h = 0;
for (let i = 1; i < stops.length; i++) {
  const dt = stops[i].exitTime - stops[i - 1].exitTime;
  if (dt <= 3_600_000) within1h++;
  if (dt <= 4 * 3_600_000) within4h++;
  if (dt <= 24 * 3_600_000) within24h++;
}

// Breakdown by barsSinceBreak (0..6)
const byBarsSinceBreak = {};
for (let b = 0; b <= 6; b++) {
  byBarsSinceBreak[`bar_${b}`] = simulatePortfolio(mscTrades.filter((t) => t.barsSinceBreak === b), { maxTotal: Infinity });
}

// MSC-only controlled ablation
const mscAblation = {
  A_msc_baseline: simulatePortfolio(mscTrades, { dedupeBos: true, maxPerSymbol: 1 }),
  B_msc_regime: simulatePortfolio(mscTrades.filter((t) => t.regimeOk), { dedupeBos: true, maxPerSymbol: 1 }),
  C_msc_mtf: simulatePortfolio(mscTrades.filter((t) => t.mtfOk), { dedupeBos: true, maxPerSymbol: 1 }),
  D_msc_struct: simulatePortfolio(mscTrades.filter((t) => t.structOk), { dedupeBos: true, maxPerSymbol: 1 }),
  E_msc_vol: simulatePortfolio(mscTrades.filter((t) => t.volOk), { dedupeBos: true, maxPerSymbol: 1 }),
  F_msc_xmk: simulatePortfolio(mscTrades.filter((t) => t.xmkOk), { dedupeBos: true, maxPerSymbol: 1 }),
  G_msc_combined: simulatePortfolio(mscTrades.filter((t) => t.regimeOk && t.structOk && t.xmkOk), { dedupeBos: true, maxPerSymbol: 1 }),
  H_msc_combined_cap3: simulatePortfolio(mscTrades.filter((t) => t.regimeOk && t.structOk && t.xmkOk), { dedupeBos: true, maxPerSymbol: 1, maxTotal: 3 })
};

const out = {
  datasetSha256,
  totalMscTrades: mscTrades.length,
  concurrencyScenarios,
  stopClustering: { totalStops: stops.length, within1h, within4h, within24h },
  byBarsSinceBreak,
  mscAblation
};

fs.mkdirSync(path.dirname(OUTPUT_PATH), { recursive: true });
fs.writeFileSync(OUTPUT_PATH, JSON.stringify(out, null, 2));
console.log("Concurrency:", JSON.stringify(concurrencyScenarios, null, 2));
console.log("Stop Clustering:", JSON.stringify(out.stopClustering));
console.log("MSC Ablation:", JSON.stringify(mscAblation, null, 2));
