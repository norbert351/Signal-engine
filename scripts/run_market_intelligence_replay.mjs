#!/usr/bin/env node
/**
 * Stage 10 Historical Replay, Component Validation & Signal-Quality Comparison
 * Runs chronologically on the frozen 42,465-candle dataset using @signal-engine/core and @signal-engine/market-data.
 */
import fs from "node:fs";
import crypto from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  analyzeMarketStructure,
  analyzeMultiTimeframe,
  analyzePairRelationship,
  buildMarketIntelligenceSnapshot,
  detectMarketRegime,
  evaluateSignalWithIntelligence,
  evaluateStrategy
} from "../packages/core/dist/index.js";
import { assessMarketDataQuality } from "../packages/market-data/dist/index.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATASET_PATH =
  process.argv[2] ??
  "/home/deploy/.gemini/antigravity-cli/brain/577af3aa-6c6c-4163-ad62-d9a91b75d769/scratch/staging_candles_42465.json";
const OUTPUT_PATH =
  process.argv[3] ??
  "/home/deploy/.gemini/antigravity-cli/brain/b1fdd4ea-f228-4956-95ff-dd558c6baf2b/scratch/market_intelligence_replay_results.json";

const EXPECTED_SHA256 = "f42b6b7339200ca1ca3dd6d165dc2c8354637ab4fd589da108f8cf706519a46c";

const rawBuf = fs.readFileSync(DATASET_PATH);
const sha256 = crypto.createHash("sha256").update(rawBuf).digest("hex");
if (sha256 !== EXPECTED_SHA256) {
  throw new Error(`Dataset SHA-256 mismatch: ${sha256} != ${EXPECTED_SHA256}`);
}
const rawRows = JSON.parse(rawBuf.toString("utf8"));

const byPair = new Map();
for (const r of rawRows) {
  const key = `${r.symbol}|${r.timeframe}`;
  if (!byPair.has(key)) byPair.set(key, []);
  byPair.get(key).push({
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
for (const bars of byPair.values()) bars.sort((a, b) => a.openTime - b.openTime);

const symbols = ["BNBUSDT", "BTCUSDT", "ETHUSDT", "SOLUSDT"];
const tfs = ["15m", "1h", "4h", "1d"];

// 1. Data quality audit on dataset streams
const dataQualityAudit = {};
for (const sym of symbols) {
  dataQualityAudit[sym] = {};
  for (const tf of tfs) {
    const bars = byPair.get(`${sym}|${tf}`) ?? [];
    const lastClose = bars.at(-1)?.closeTime ?? Date.now();
    const norm = bars.map((b) => ({
      provider: "binance_usdm",
      market: "crypto_perpetual",
      symbol: sym,
      interval: tf,
      openTime: new Date(b.openTime),
      closeTime: new Date(b.closeTime),
      open: String(b.open),
      high: String(b.high),
      low: String(b.low),
      close: String(b.close),
      volume: String(b.volume),
      complete: true
    }));
    const dq = assessMarketDataQuality({
      symbol: sym,
      provider: "binance_usdm",
      market: "crypto_perpetual",
      timeframe: tf,
      candles: norm,
      now: new Date(lastClose + 1000)
    });
    dataQualityAudit[sym][tf] = {
      candles: dq.candleCount,
      state: dq.qualityState,
      completenessPct: dq.completenessPct,
      missing: dq.missingCandleCount,
      invalid: dq.invalidCount
    };
  }
}

// 2. Non-repainting verification on real BTCUSDT 4h & 1h
const btc4h = byPair.get("BTCUSDT|4h");
const splitIdx = Math.floor(btc4h.length * 0.7);
const prefixStruct = analyzeMarketStructure(btc4h.slice(0, splitIdx), 2, 2);
const fullStruct = analyzeMarketStructure(btc4h, 2, 2);
const prefixBos = prefixStruct.events.filter((e) => e.type.startsWith("BOS") || e.type.startsWith("CHOCH"));
const fullBosBeforeSplit = fullStruct.events.filter(
  (e) => (e.type.startsWith("BOS") || e.type.startsWith("CHOCH")) && e.index < splitIdx
);
const nonRepaintingVerified = JSON.stringify(prefixBos) === JSON.stringify(fullBosBeforeSplit);

// 3. Regime & MTF distribution across chronological replay points (every 4th 4h bar after warmup)
const regimeCounts = {};
const mtfCounts = {};
let snapshotCount = 0;
const tReplayStart = Date.now();

for (const sym of symbols) {
  const d1 = byPair.get(`${sym}|1d`) ?? [];
  const h4 = byPair.get(`${sym}|4h`) ?? [];
  const h1 = byPair.get(`${sym}|1h`) ?? [];
  const m15 = byPair.get(`${sym}|15m`) ?? [];
  for (let i = 80; i < h4.length; i += 4) {
    const ts = h4[i].closeTime;
    const snap = buildMarketIntelligenceSnapshot({
      symbol: sym,
      market: "crypto_perpetual",
      provider: "binance_usdm",
      snapshotTimestamp: ts,
      primaryTimeframe: "4h",
      candlesByTimeframe: { "1d": d1, "4h": h4, "1h": h1, "15m": m15 }
    });
    snapshotCount += 1;
    const reg = snap.multiTimeframe.primaryTimeframeRegime;
    const align = snap.multiTimeframe.structuralAlignment;
    regimeCounts[reg] = (regimeCounts[reg] ?? 0) + 1;
    mtfCounts[align] = (mtfCounts[align] ?? 0) + 1;
  }
}
const replayLatencyMs = Date.now() - tReplayStart;

// 4. Cross-market correlations (1h & 4h)
const crossMarketResults = [];
for (const tf of ["1h", "4h"]) {
  const btc = byPair.get(`BTCUSDT|${tf}`);
  for (const peer of ["ETHUSDT", "BNBUSDT", "SOLUSDT"]) {
    crossMarketResults.push(
      analyzePairRelationship({
        symbolA: "BTCUSDT",
        candlesA: btc,
        symbolB: peer,
        candlesB: byPair.get(`${peer}|${tf}`),
        timeframe: tf,
        windowBars: 120
      })
    );
  }
}

// 5. Controlled Signal-Quality Comparison (chronological replay on 1h with 4h HTF, 10 bps round-trip cost)
const COST_BPS = 0.001; // 10 bps round-trip
function simulateTrades(trades) {
  let wins = 0;
  let grossSum = 0;
  let netSum = 0;
  let posSum = 0;
  let negSum = 0;
  let eq = 1.0;
  let peak = 1.0;
  let maxDd = 0;
  for (const t of trades) {
    if (t.netRet > 0) {
      wins += 1;
      posSum += t.netRet;
    } else {
      negSum += Math.abs(t.netRet);
    }
    grossSum += t.grossRet;
    netSum += t.netRet;
    eq *= 1 + t.netRet * 0.01 / Math.max(0.002, t.stopPct); // 1% risk per trade
    if (eq > peak) peak = eq;
    const dd = (peak - eq) / peak;
    if (dd > maxDd) maxDd = dd;
  }
  const n = trades.length;
  return {
    trades: n,
    winRate: n ? Number((wins / n).toFixed(4)) : 0,
    unsizedGrossExp: n ? Number((grossSum / n).toFixed(6)) : 0,
    unsizedNetExp: n ? Number((netSum / n).toFixed(6)) : 0,
    unsizedPf: negSum > 0 ? Number((posSum / negSum).toFixed(4)) : posSum > 0 ? 999 : 0,
    compReturn: Number((eq - 1).toFixed(4)),
    maxDrawdown: Number(maxDd.toFixed(4))
  };
}

const allSignals = [];
const shadowEvaluations = [];

for (const sym of symbols) {
  const h1 = byPair.get(`${sym}|1h`) ?? [];
  const h4 = byPair.get(`${sym}|4h`) ?? [];
  const d1 = byPair.get(`${sym}|1d`) ?? [];
  const splitCut = h1[Math.floor(h1.length * 0.7)]?.closeTime ?? 0;

  for (let i = 100; i < h1.length - 25; i++) {
    const entryWindow = h1.slice(Math.max(0, i - 250), i + 1);
    const sigTime = h1[i].closeTime;
    const trendWindow = h4.filter((b) => b.closeTime <= sigTime).slice(-250);
    if (trendWindow.length < 60) continue;

    for (const stratKey of ["ema-trend-pullback", "market-structure-continuation"]) {
      const res = evaluateStrategy(stratKey, {
        symbol: sym,
        timeframe: "1h",
        entryCandles: entryWindow,
        trendCandles: trendWindow
      });
      if (!res) continue;

      const mtf = analyzeMultiTimeframe({
        symbol: sym,
        snapshotTimestamp: sigTime,
        candlesByTimeframe: { "1d": d1, "4h": trendWindow, "1h": entryWindow }
      });

      const snap = buildMarketIntelligenceSnapshot({
        symbol: sym,
        market: "crypto_perpetual",
        provider: "binance_usdm",
        snapshotTimestamp: sigTime,
        primaryTimeframe: "1h",
        candlesByTimeframe: { "1d": d1, "4h": trendWindow, "1h": entryWindow }
      });

      const shadow = evaluateSignalWithIntelligence({
        snapshot: snap,
        strategyKey: stratKey,
        strategyVersion: 1,
        direction: res.direction,
        entry: res.candidate.entry,
        stopLoss: res.candidate.stopLoss,
        targets: res.candidate.targets,
        quantitativeValid: true,
        strategyEnabled: false, // Shadow mode: strategies remain disabled
        strategyApproved: false,
        instrumentAvailable: true
      });
      shadowEvaluations.push({
        symbol: sym,
        strategyKey: stratKey,
        direction: res.direction,
        eligible: shadow.eligible,
        advisoryWarnings: shadow.advisoryWarnings.length
      });

      // Next-bar open entry simulation (max 24h hold)
      const entryBar = h1[i + 1];
      const entryPx = entryBar.open;
      const sl = res.candidate.stopLoss;
      const tp1 = res.candidate.targets[0];
      const stopPct = Math.abs(entryPx - sl) / entryPx;
      let exitPx = h1[Math.min(h1.length - 1, i + 24)].close;
      for (let j = i + 1; j <= Math.min(h1.length - 1, i + 24); j++) {
        const b = h1[j];
        if (res.direction === "LONG") {
          if (b.low <= sl) { exitPx = sl; break; }
          if (b.high >= tp1) { exitPx = tp1; break; }
        } else {
          if (b.high >= sl) { exitPx = sl; break; }
          if (b.low <= tp1) { exitPx = tp1; break; }
        }
      }
      const grossRet = res.direction === "LONG" ? (exitPx - entryPx) / entryPx : (entryPx - exitPx) / entryPx;
      const netRet = grossRet - COST_BPS;

      allSignals.push({
        symbol: sym,
        strategyKey: stratKey,
        isOos: sigTime >= splitCut,
        alignedHtf: shadow.advisoryWarnings.length === 0,
        strongOrPartial: mtf.structuralAlignment === "STRONG_ALIGNMENT" || mtf.structuralAlignment === "PARTIAL_ALIGNMENT",
        grossRet,
        netRet,
        stopPct
      });
    }
  }
}

const baselineStats = simulateTrades(allSignals);
const alignedStats = simulateTrades(allSignals.filter((s) => s.alignedHtf));
const warnedStats = simulateTrades(allSignals.filter((s) => !s.alignedHtf));
const oosBaselineStats = simulateTrades(allSignals.filter((s) => s.isOos));
const oosAlignedStats = simulateTrades(allSignals.filter((s) => s.isOos && s.alignedHtf));

const report = {
  datasetSha256: sha256,
  totalCandles: rawRows.length,
  dataQualityAudit,
  nonRepaintingVerified,
  snapshotCount,
  replayLatencyMs,
  avgSnapshotLatencyMs: Number((replayLatencyMs / Math.max(1, snapshotCount)).toFixed(3)),
  regimeCounts,
  mtfCounts,
  crossMarketResults,
  signalComparison: {
    baseline: baselineStats,
    intelligenceAligned: alignedStats,
    intelligenceWarned: warnedStats,
    oosBaseline: oosBaselineStats,
    oosIntelligenceAligned: oosAlignedStats
  },
  shadowSummary: {
    totalEvaluated: shadowEvaluations.length,
    eligiblePublished: shadowEvaluations.filter((s) => s.eligible).length,
    withAdvisoryWarnings: shadowEvaluations.filter((s) => s.advisoryWarnings > 0).length
  }
};

fs.mkdirSync(path.dirname(OUTPUT_PATH), { recursive: true });
fs.writeFileSync(OUTPUT_PATH, JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
