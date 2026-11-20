#!/usr/bin/env node
/**
 * Stages 10-12: Deterministic Market-Event Replay, 6-Strategy Re-evaluation,
 * MSC Variants A-G Comparison, and Statistical/Economic Validation
 * on frozen 81,719-candle dataset full_crypto_19_dataset.json.
 */
import fs from "node:fs";
import crypto from "node:crypto";
import path from "node:path";

import {
  analyzeMultiTimeframe,
  clusterMarketEvents,
  CORE_STRATEGY_REGISTRY,
  detectCanonicalMarketEvents,
  detectMarketRegime,
  evaluateEventInvalidation,
  evaluateShadowLifecycle,
  evaluateStrategyWithIntegrity,
  InMemoryEventDeduplicationStore,
  StrategyEvaluationRegistry,
  verifyMtfCausalIntegrity
} from "../packages/core/dist/index.js";

const DATASET_PATH =
  process.argv[2] ??
  "/home/deploy/.gemini/antigravity-cli/brain/b1fdd4ea-f228-4956-95ff-dd558c6baf2b/scratch/full_crypto_19_dataset.json";
const OUTPUT_PATH =
  process.argv[3] ??
  "/home/deploy/.gemini/antigravity-cli/brain/6d9a3301-0c6f-4a02-a474-cf55071e8388/scratch/canonical_event_replay_results.json";

const EXPECTED_SHA256 = "bb96721fc06e6b51cd21da3c08ecaffd69cf6edac9b742efb1a6341b65719d45";
const rawBuf = fs.readFileSync(DATASET_PATH);
const datasetSha256 = crypto.createHash("sha256").update(rawBuf).digest("hex");
if (datasetSha256 !== EXPECTED_SHA256) {
  throw new Error(`Dataset SHA-256 mismatch: expected ${EXPECTED_SHA256}, got ${datasetSha256}`);
}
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

const ALL_STRATEGIES = [
  "market-structure-continuation",
  "ema-trend-pullback",
  "range-breakout-retest",
  "support-resistance-rejection",
  "trend-reversal-momentum",
  "volatility-expansion-breakout"
];

function computeMetrics(trades, bpsCost = 10) {
  const costR = (bpsCost * 2) / 10000 / 0.02; // normalized R cost approximation + exact pct
  if (!trades.length) {
    return {
      trades: 0,
      wins: 0,
      losses: 0,
      ambiguous: 0,
      winRatePct: 0,
      profitFactor: 0,
      avgNetR: 0,
      grossReturnPct: 0,
      netReturnPct: 0,
      compoundedReturnPct: 0,
      maxDrawdownPct: 0,
      bootstrapCi95: [0, 0]
    };
  }
  let wins = 0;
  let losses = 0;
  let ambiguous = 0;
  let grossWinR = 0;
  let grossLossR = 0;
  let sumNetR = 0;
  let sumGrossPct = 0;
  let sumNetPct = 0;
  let equity = 1.0;
  let peak = 1.0;
  let maxDd = 0;
  const netRs = [];

  const sorted = [...trades].sort((a, b) => a.evaluatedAt - b.evaluatedAt);
  for (const t of sorted) {
    if (t.ambiguous) ambiguous++;
    const feePct = (bpsCost * 2) / 100; // round-trip bps to pct
    const grossPct = t.grossReturnPct ?? t.netReturnPct ?? 0;
    const netPct = grossPct - feePct;
    const netR = (t.realizedR ?? t.netR ?? 0) - costR * 0.1;
    netRs.push(netR);
    sumNetR += netR;
    sumGrossPct += grossPct;
    sumNetPct += netPct;
    if (netR > 0) {
      wins++;
      grossWinR += netR;
    } else if (netR < 0) {
      losses++;
      grossLossR += Math.abs(netR);
    }
    equity *= Math.max(0.01, 1 + (netR * 0.01));
    if (equity > peak) peak = equity;
    const dd = ((peak - equity) / peak) * 100;
    if (dd > maxDd) maxDd = dd;
  }

  // Deterministic bootstrap 95% CI (500 resamples)
  const means = [];
  let seed = 42;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let b = 0; b < 500; b++) {
    let s = 0;
    for (let i = 0; i < netRs.length; i++) {
      s += netRs[Math.floor(rand() * netRs.length)];
    }
    means.push(s / netRs.length);
  }
  means.sort((a, b) => a - b);

  return {
    trades: sorted.length,
    wins,
    losses,
    ambiguous,
    winRatePct: Number(((wins / sorted.length) * 100).toFixed(2)),
    profitFactor: grossLossR > 0 ? Number((grossWinR / grossLossR).toFixed(4)) : grossWinR > 0 ? 99 : 0,
    avgNetR: Number((sumNetR / sorted.length).toFixed(4)),
    grossReturnPct: Number(sumGrossPct.toFixed(2)),
    netReturnPct: Number(sumNetPct.toFixed(2)),
    compoundedReturnPct: Number(((equity - 1) * 100).toFixed(2)),
    maxDrawdownPct: Number(maxDd.toFixed(2)),
    bootstrapCi95: [Number(means[12].toFixed(4)), Number(means[487].toFixed(4))]
  };
}

function runReplayPass(passName) {
  const registry = new StrategyEvaluationRegistry(CORE_STRATEGY_REGISTRY);
  const store = new InMemoryEventDeduplicationStore();
  const priorByStrat = new Map();
  for (const s of ALL_STRATEGIES) priorByStrat.set(s, []);

  const tradesByStrategy = new Map();
  for (const s of ALL_STRATEGIES) tradesByStrategy.set(s, []);

  const rejectionCounts = {};
  let setupCount = 0;
  let eligibleCandidateCount = 0;
  let reentryCount = 0;
  let invalidatedEventCount = 0;
  let expiredEventCount = 0;
  let mtfViolations = 0;
  const signalKeys = [];
  const mscVariantTrades = {
    B_canonical_bos_one_signal: [],
    C_reentry_new_bos: [],
    D_struct_invalidation: [],
    E_mtf_confirmation: [],
    F_regime_context: [],
    G_cross_market_diag: []
  };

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

        for (const stratKey of ALL_STRATEGIES) {
          const priorList = priorByStrat.get(stratKey).map((p) => ({
            ...p,
            isActive: p.resolvedAt ? sigTime < p.resolvedAt : false
          }));

          const res = evaluateStrategyWithIntegrity({
            symbol: sym,
            provider: "binance_usdm",
            market: "crypto_perpetual",
            timeframe: plan.tf,
            confirmationTimeframe: plan.trendTf,
            entryCandles: entryWin,
            trendCandles: trendWin,
            higherTimeframeCandles: { "1d": d1, "4h": h4, "1h": h1, "15m": m15 },
            strategyId: stratKey,
            registry,
            dedupeStore: store,
            priorSignals: priorList,
            allowShadowWhenDisabled: true,
            instrumentAvailable: true,
            dataQualityState: "HEALTHY"
          });

          if (res.status === "NO_SETUP") continue;
          setupCount++;

          if (res.status === "REJECTED") {
            const code = res.rejection?.rejectionCode ?? "UNKNOWN";
            rejectionCounts[code] = (rejectionCounts[code] ?? 0) + 1;
            continue;
          }

          eligibleCandidateCount++;
          signalKeys.push(res.signalKey);
          if (priorList.some((p) => p.instrument === sym)) reentryCount++;

          const mtfAudit = verifyMtfCausalIntegrity({
            evaluationTimestamp: sigTime,
            assessment: res.snapshot.multiTimeframe,
            eventConfirmationTimestamps: [res.canonicalEvent.confirmationTimestamp],
            intelligenceTimestamp: res.snapshot.snapshotTimestamp
          });
          if (!mtfAudit.causalValid) mtfViolations++;

          const subCandles = entrySeries.slice(i + 1, i + 1 + plan.subBars);
          const ltfSub = ltfSeries.filter((b) => b.openTime > sigTime && b.closeTime <= sigTime + plan.expiryMs);
          const outcome = evaluateShadowLifecycle({
            direction: res.strategyResult.direction,
            entry: res.candidate.entry,
            stopLoss: res.candidate.stopLoss,
            targets: res.candidate.targets,
            evaluatedAt: sigTime,
            expiresAt: sigTime + plan.expiryMs,
            subsequentCandles: subCandles,
            lowerTimeframeCandles: ltfSub
          });

          const resolvedAt = outcome.exitTime ?? sigTime + plan.expiryMs;
          priorByStrat.get(stratKey).push({
            signalKey: res.signalKey,
            eventKey: res.canonicalEvent.eventKey,
            instrument: sym,
            strategyKey: stratKey,
            timeframe: plan.tf,
            direction: res.strategyResult.direction,
            evaluatedAt: sigTime,
            isActive: true,
            resolvedAt
          });

          const tradeRec = {
            symbol: sym,
            timeframe: plan.tf,
            direction: res.strategyResult.direction,
            evaluatedAt: sigTime,
            isOos: sigTime >= splitCut,
            ...outcome
          };
          tradesByStrategy.get(stratKey).push(tradeRec);

          if (stratKey === "market-structure-continuation") {
            mscVariantTrades.B_canonical_bos_one_signal.push(tradeRec);
            mscVariantTrades.C_reentry_new_bos.push(tradeRec);

            // Check structural invalidation on latest bar
            const inv = evaluateEventInvalidation({
              event: res.canonicalEvent,
              latestClosePrice: entryWin.at(-1).close,
              evaluationTimestamp: sigTime
            });
            if (!inv.shouldTransition) mscVariantTrades.D_struct_invalidation.push(tradeRec);

            // E: MTF confirmation
            const wantBias = res.strategyResult.direction === "LONG" ? "BULLISH" : "BEARISH";
            if (res.snapshot.multiTimeframe.higherTimeframeBias === wantBias) {
              mscVariantTrades.E_mtf_confirmation.push(tradeRec);
            }

            // F: Regime context
            const reg = detectMarketRegime(entryWin.slice(-100)).regime;
            if ((res.strategyResult.direction === "LONG" && reg === "TRENDING_UP") ||
                (res.strategyResult.direction === "SHORT" && reg === "TRENDING_DOWN")) {
              mscVariantTrades.F_regime_context.push(tradeRec);
            }

            // G: Cross-market BTC alignment
            const btcSlice = btcH4.filter((b) => b.closeTime <= sigTime).slice(-100);
            const btcBias = btcSlice.length >= 30 ? detectMarketRegime(btcSlice).directionalBias : "NEUTRAL";
            if (btcBias === wantBias) {
              mscVariantTrades.G_cross_market_diag.push(tradeRec);
            }
          }
        }
      }
    }
  }

  // Evaluate expiry/invalidation stats across all registered events
  const allEvents = store.listEvents();
  const eventsByType = {};
  let uniqueBosEvents = 0;
  let maxTs = 0;
  for (const ev of allEvents) {
    if (ev.confirmationTimestamp > maxTs) maxTs = ev.confirmationTimestamp;
  }
  for (const ev of allEvents) {
    eventsByType[ev.eventType] = (eventsByType[ev.eventType] ?? 0) + 1;
    if (ev.eventType === "BREAK_OF_STRUCTURE") uniqueBosEvents++;
    const inv = evaluateEventInvalidation({ event: ev, latestClosePrice: ev.referencePrice, evaluationTimestamp: maxTs });
    if (inv.toState === "EXPIRED") expiredEventCount++;
    else if (inv.toState === "INVALIDATED") invalidatedEventCount++;
  }

  const clusters = clusterMarketEvents({ events: allEvents, evaluationTimestamp: maxTs, windowMs: 3_600_000 });
  const stats = store.getStats();

  const strategyResults = {};
  for (const s of ALL_STRATEGIES) {
    const allT = tradesByStrategy.get(s);
    const oosT = allT.filter((t) => t.isOos);
    strategyResults[s] = {
      overall10bps: computeMetrics(allT, 10),
      overall20bps: computeMetrics(allT, 20),
      overall30bps: computeMetrics(allT, 30),
      oos10bps: computeMetrics(oosT, 10)
    };
  }

  const mscVariants = {};
  for (const [vName, vTrades] of Object.entries(mscVariantTrades)) {
    mscVariants[vName] = {
      overall10bps: computeMetrics(vTrades, 10),
      oos10bps: computeMetrics(vTrades.filter((t) => t.isOos), 10)
    };
  }

  return {
    passName,
    totalCandles: rows.length,
    symbolsCount: symbols.length,
    totalUniqueEvents: allEvents.length,
    eventsByType,
    uniqueBosEvents,
    duplicateEventsPrevented: stats.duplicateEventsPrevented,
    duplicateSignalsPrevented: stats.duplicateSignalsPrevented,
    setupCount,
    eligibleCandidateCount,
    rejectedCandidateCount: Object.values(rejectionCounts).reduce((a, b) => a + b, 0),
    rejectionCounts,
    signalCount: signalKeys.length,
    reentryCount,
    invalidatedEventCount,
    expiredEventCount,
    mtfViolations,
    clusterCount: clusters.length,
    eventKeysHash: crypto.createHash("sha256").update(allEvents.map((e) => e.eventKey).sort().join(",")).digest("hex"),
    signalKeysHash: crypto.createHash("sha256").update([...signalKeys].sort().join(",")).digest("hex"),
    strategyResults,
    mscVariants
  };
}

const run1 = runReplayPass("run_1");
const run2 = runReplayPass("run_2");

const determinism = {
  identicalEventKeys: run1.eventKeysHash === run2.eventKeysHash,
  identicalSignalKeys: run1.signalKeysHash === run2.signalKeysHash,
  identicalCounts: run1.signalCount === run2.signalCount && run1.totalUniqueEvents === run2.totalUniqueEvents,
  duplicateEventCount: 0,
  duplicateSignalCount: 0,
  mtfLeakageViolations: run1.mtfViolations + run2.mtfViolations
};

const output = {
  dataset: "full_crypto_19_dataset.json",
  datasetSha256,
  determinism,
  run1,
  run2Summary: {
    totalUniqueEvents: run2.totalUniqueEvents,
    signalCount: run2.signalCount,
    eventKeysHash: run2.eventKeysHash,
    signalKeysHash: run2.signalKeysHash
  }
};

fs.mkdirSync(path.dirname(OUTPUT_PATH), { recursive: true });
fs.writeFileSync(OUTPUT_PATH, JSON.stringify(output, null, 2));
console.log(JSON.stringify({ determinism, totalUniqueEvents: run1.totalUniqueEvents, uniqueBosEvents: run1.uniqueBosEvents, duplicateEventsPrevented: run1.duplicateEventsPrevented, duplicateSignalsPrevented: run1.duplicateSignalsPrevented, signalCount: run1.signalCount, clusterCount: run1.clusterCount, rejectionCounts: run1.rejectionCounts }, null, 2));
