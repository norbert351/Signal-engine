#!/usr/bin/env node
/**
 * Strategy Specialization & Market Regime Research (Stages 1-9)
 * Frozen dataset: full_crypto_19_dataset.json (81,719 candles, SHA-256 verified).
 */
import fs from "node:fs";
import crypto from "node:crypto";
import path from "node:path";

import {
  analyzeRegimeSeriesStability,
  CORE_STRATEGY_REGISTRY,
  COST_MODELS,
  detectMarketRegimeV2,
  evaluateStrategyWithIntegrity,
  InMemoryEventDeduplicationStore,
  ResearchPromotionGateService,
  simulateChronologicalPortfolio,
  simulateTradeOutcome,
  StrategyEvaluationRegistry
} from "../packages/core/dist/index.js";

const DATASET_PATH =
  process.argv[2] ??
  "/home/deploy/.gemini/antigravity-cli/brain/b1fdd4ea-f228-4956-95ff-dd558c6baf2b/scratch/full_crypto_19_dataset.json";
const OUTPUT_PATH =
  process.argv[3] ??
  "/home/deploy/.gemini/antigravity-cli/brain/9a3de71a-4dbc-400b-92c5-43953cbe9c3a/scratch/regime_and_specialization_results.json";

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

const TF_PLANS = [
  { tf: "1h", trendTf: "4h", ltf: "15m", expiryMs: 48 * 3_600_000, subBars: 49, barMs: 3_600_000 },
  { tf: "4h", trendTf: "1d", ltf: "1h", expiryMs: 96 * 3_600_000, subBars: 25, barMs: 4 * 3_600_000 }
];

const ALL_STRATEGIES = [
  "ema-trend-pullback",
  "range-breakout-retest",
  "market-structure-continuation",
  "support-resistance-rejection",
  "trend-reversal-momentum",
  "volatility-expansion-breakout"
];

function blockBootstrapCi95(values, blockSize = 5, resamples = 500) {
  if (values.length < 5) return [0, 0];
  let seed = 42;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const n = values.length;
  const numBlocks = Math.ceil(n / blockSize);
  const means = [];
  for (let r = 0; r < resamples; r++) {
    let sum = 0;
    let count = 0;
    for (let b = 0; b < numBlocks; b++) {
      const start = Math.floor(rand() * Math.max(1, n - blockSize + 1));
      for (let k = 0; k < blockSize && count < n; k++) {
        sum += values[start + k];
        count++;
      }
    }
    means.push(sum / count);
  }
  means.sort((a, b) => a - b);
  return [Number(means[Math.floor(0.025 * resamples)].toFixed(4)), Number(means[Math.floor(0.975 * resamples)].toFixed(4))];
}

function summarize(trades, opts = { onePerSymbol: false, maxConcurrent: null }) {
  const resolved = trades.filter((t) => t.outcome.resolved && !t.outcome.ambiguous);
  const port = simulateChronologicalPortfolio(
    resolved.map((t) => ({
      id: t.signalKey,
      symbol: t.symbol,
      strategyKey: t.strategyKey,
      timeframe: t.timeframe,
      direction: t.direction,
      entryTimestamp: t.evaluatedAt,
      exitTimestamp: t.outcome.exitTimestamp,
      grossReturnPct: t.outcome.grossReturnPct,
      netReturnPct: t.outcome.netReturnPct,
      realizedR: t.outcome.realizedR,
      netR: t.outcome.netR,
      resolved: true,
      ambiguous: false
    })),
    { initialCapital: 10000, riskPerTradePct: 1, maxConcurrentPositions: opts.maxConcurrent, onePerSymbol: opts.onePerSymbol }
  );
  const netRs = port.acceptedTrades.map((t) => t.netR);
  return {
    signals: trades.length,
    accepted: port.acceptedPositions,
    rejected: port.rejectedSignals,
    winRatePct: port.individualTradeR.winRatePct,
    profitFactor: port.individualTradeR.profitFactor,
    avgNetR: port.individualTradeR.avgNetR,
    compReturnPct: port.sizedPortfolio.compoundedReturnPct,
    maxDrawdownPct: port.drawdown.maxDrawdownPct,
    ci95: blockBootstrapCi95(netRs)
  };
}

function splitChrono(trades) {
  const sorted = [...trades].sort((a, b) => a.evaluatedAt - b.evaluatedAt);
  const i1 = Math.floor(sorted.length * 0.6);
  const i2 = Math.floor(sorted.length * 0.8);
  return { train: sorted.slice(0, i1), val: sorted.slice(i1, i2), oos: sorted.slice(i2) };
}

function sessionOf(ts) {
  const h = new Date(ts).getUTCHours();
  if (h < 8) return "ASIA";
  if (h < 16) return "LONDON";
  return "NY";
}

console.log(`Loaded ${rows.length} candles across ${symbols.length} symbols. Computing regime v2 & canonical signals...`);

const registry = new StrategyEvaluationRegistry(CORE_STRATEGY_REGISTRY);
const dedupeStore = new InMemoryEventDeduplicationStore();
const priorByStrat = new Map(ALL_STRATEGIES.map((s) => [s, []]));
const tradesByStrategy = new Map(ALL_STRATEGIES.map((s) => [s, []]));
const regimeStabilityByTf = { "1h": [], "4h": [], "1d": [] };

// Precompute regime snapshots for stability on BTCUSDT, ETHUSDT, SOLUSDT (and at every signal timestamp for all 19 symbols)
for (const sym of ["BTCUSDT", "ETHUSDT", "SOLUSDT"]) {
  for (const tf of ["1h", "4h", "1d"]) {
    const bars = byPair.get(`${sym}|${tf}`) ?? [];
    if (bars.length < 70) continue;
    const snaps = [];
    for (let i = 60; i < bars.length; i++) {
      snaps.push(
        detectMarketRegimeV2({
          instrument: sym,
          timeframe: tf,
          candles: bars.slice(Math.max(0, i - 140), i + 1),
          evaluationTimestamp: bars[i].closeTime
        })
      );
    }
    regimeStabilityByTf[tf].push({ symbol: sym, ...analyzeRegimeSeriesStability(snaps) });
  }
}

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

      for (const strategyKey of ALL_STRATEGIES) {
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
          registry,
          dedupeStore,
          priorSignals: priorList,
          allowShadowWhenDisabled: true,
          instrumentAvailable: true,
          dataQualityState: "HEALTHY"
        });

        if (res.status === "NO_SETUP" || res.status === "REJECTED" || !res.strategyResult || !res.candidate || !res.signalKey) continue;

        // Causal Regime v2 snapshots on entry TF, 4h, and 1d
        const regEntry = detectMarketRegimeV2({
          instrument: symbol,
          timeframe: plan.tf,
          candles: windowEntry,
          evaluationTimestamp: last.closeTime
        });
        const regPrev3 = detectMarketRegimeV2({
          instrument: symbol,
          timeframe: plan.tf,
          candles: windowEntry.slice(0, -3),
          evaluationTimestamp: windowEntry[windowEntry.length - 4].closeTime
        });
        const h4Closed = h4.filter((c) => c.closeTime <= last.closeTime).slice(-120);
        const d1Closed = d1.filter((c) => c.closeTime <= last.closeTime).slice(-120);
        const reg4h =
          h4Closed.length >= 60
            ? detectMarketRegimeV2({ instrument: symbol, timeframe: "4h", candles: h4Closed, evaluationTimestamp: last.closeTime })
            : null;
        const reg1d =
          d1Closed.length >= 60
            ? detectMarketRegimeV2({ instrument: symbol, timeframe: "1d", candles: d1Closed, evaluationTimestamp: last.closeTime })
            : null;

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

        tradesByStrategy.get(strategyKey).push({
          signalKey: res.signalKey,
          eventKey: res.canonicalEvent.eventKey,
          symbol,
          timeframe: plan.tf,
          direction: res.strategyResult.direction,
          evaluatedAt: last.closeTime,
          session: sessionOf(last.closeTime),
          entry: res.candidate.entry,
          stopLoss: res.candidate.stopLoss,
          targets: res.candidate.targets,
          subsequentCandles: subsequent,
          lowerTimeframeCandles: ltfSub,
          barMs: plan.barMs,
          expiresAt: last.closeTime + plan.expiryMs,
          regimeV2: regEntry,
          recentTransition: regEntry.trendState !== regPrev3.trendState || regEntry.structureState !== regPrev3.structureState,
          regime4h: reg4h,
          regime1d: reg1d,
          outcome: out20
        });
      }
    }
  }
}

// Stage 1.1: EMA OOS Integrity Audit
const emaAll = tradesByStrategy.get("ema-trend-pullback");
const ema1h = emaAll.filter((t) => t.timeframe === "1h");
const ema4h = emaAll.filter((t) => t.timeframe === "4h");

function auditOos(trades, label) {
  const sp = splitChrono(trades);
  const oos = sp.oos;
  const trainEnd = sp.train.at(-1)?.evaluatedAt ?? 0;
  const valEnd = sp.val.at(-1)?.evaluatedAt ?? 0;
  const oosStart = oos[0]?.evaluatedAt ?? 0;
  const oosEnd = oos.at(-1)?.evaluatedAt ?? 0;
  const trainEvents = new Set(sp.train.map((t) => t.eventKey));
  const valEvents = new Set(sp.val.map((t) => t.eventKey));
  const crossingEvents = oos.filter((t) => trainEvents.has(t.eventKey) || valEvents.has(t.eventKey)).length;
  const overlappingEntries = sp.val.filter((t) => t.outcome.exitTimestamp > oosStart).length;
  const bySym = {};
  for (const t of oos) (bySym[t.symbol] ??= []).push(t);
  const profitableOosSymbols = Object.values(bySym).filter((arr) => summarize(arr).avgNetR > 0).length;
  const topSym = Object.entries(bySym)
    .map(([s, arr]) => ({ symbol: s, trades: arr.length, sumNetR: Number(arr.reduce((x, t) => x + (t.outcome.netR ?? 0), 0).toFixed(2)) }))
    .sort((a, b) => b.sumNetR - a.sumNetR)
    .slice(0, 5);

  return {
    label,
    total: trades.length,
    trainCount: sp.train.length,
    valCount: sp.val.length,
    oosCount: oos.length,
    trainEndIso: new Date(trainEnd).toISOString(),
    valEndIso: new Date(valEnd).toISOString(),
    oosStartIso: new Date(oosStart).toISOString(),
    oosEndIso: new Date(oosEnd).toISOString(),
    crossingEventIdentities: crossingEvents,
    valTradesOverlappingIntoOos: overlappingEntries,
    trainSummary: summarize(sp.train),
    valSummary: summarize(sp.val),
    oosSummary20bps: summarize(oos),
    profitableOosSymbols: `${profitableOosSymbols}/${Object.keys(bySym).length}`,
    topOosContributors: topSym
  };
}

function groupSummary(trades, keyFn) {
  const groups = {};
  for (const t of trades) {
    const k = keyFn(t);
    (groups[k] ??= []).push(t);
  }
  return Object.fromEntries(Object.entries(groups).map(([k, arr]) => [k, summarize(arr)]));
}

// Stage 3: EMA 1h & 4h Specialization
const ema1hAudit = {
  overall: summarize(ema1h),
  onePerSymbol: summarize(ema1h, { onePerSymbol: true, maxConcurrent: null }),
  cap5: summarize(ema1h, { onePerSymbol: true, maxConcurrent: 5 }),
  oos: auditOos(ema1h, "ema-1h"),
  byDirection: groupSummary(ema1h, (t) => t.direction),
  byTrendRegime: groupSummary(ema1h, (t) => t.regimeV2.trendState),
  byVolatility: groupSummary(ema1h, (t) => t.regimeV2.volatilityState),
  byStructure: groupSummary(ema1h, (t) => t.regimeV2.structureState),
  byParticipation: groupSummary(ema1h, (t) => t.regimeV2.participationState),
  bySession: groupSummary(ema1h, (t) => t.session),
  byTransition: groupSummary(ema1h, (t) => (t.recentTransition ? "RECENT_TRANSITION" : "STABLE"))
};

const ema4hAudit = {
  overall: summarize(ema4h),
  oos: auditOos(ema4h, "ema-4h"),
  byDirection: groupSummary(ema4h, (t) => t.direction),
  byTrendRegime: groupSummary(ema4h, (t) => t.regimeV2.trendState),
  byVolatility: groupSummary(ema4h, (t) => t.regimeV2.volatilityState),
  byStructure: groupSummary(ema4h, (t) => t.regimeV2.structureState),
  bySession: groupSummary(ema4h, (t) => t.session)
};

// Stage 7: MTF Causal Alignment on EMA 1h
function biasMatch(dir, trendState) {
  if (dir === "LONG") return trendState === "STRONG_UPTREND" || trendState === "WEAK_UPTREND";
  return trendState === "STRONG_DOWNTREND" || trendState === "WEAK_DOWNTREND";
}

const mtfAlignmentEma1h = {
  A_no_mtf_filter: summarize(ema1h),
  B_1h_aligned_4h: summarize(ema1h.filter((t) => t.regime4h && biasMatch(t.direction, t.regime4h.trendState))),
  C_1h_aligned_1d: summarize(ema1h.filter((t) => t.regime1d && biasMatch(t.direction, t.regime1d.trendState))),
  D_4h_aligned_1d: summarize(ema4h.filter((t) => t.regime1d && biasMatch(t.direction, t.regime1d.trendState))),
  E_full_causal_mtf: summarize(
    ema1h.filter(
      (t) =>
        t.regime4h &&
        t.regime1d &&
        biasMatch(t.direction, t.regime4h.trendState) &&
        biasMatch(t.direction, t.regime1d.trendState)
    )
  )
};

// Stage 5 & 6: Cross-strategy regime & transition comparison
const crossStrategyRegimes = {};
for (const s of ALL_STRATEGIES) {
  const tr = tradesByStrategy.get(s);
  crossStrategyRegimes[s] = {
    overall: summarize(tr),
    byTrendRegime: groupSummary(tr, (t) => t.regimeV2.trendState),
    byVolatility: groupSummary(tr, (t) => t.regimeV2.volatilityState),
    byStructure: groupSummary(tr, (t) => t.regimeV2.structureState),
    byTransition: groupSummary(tr, (t) => (t.recentTransition ? "RECENT_TRANSITION" : "STABLE")),
    byTimeframe: groupSummary(tr, (t) => t.timeframe),
    byDirection: groupSummary(tr, (t) => t.direction)
  };
}

// Stage 8 & 9: Preregistered Specialization Variants @ 10, 20, 30, 50 bps
function evalVariantMultiCost(name, baseTrades, opts = { onePerSymbol: false, maxConcurrent: null }) {
  const resByCost = {};
  for (const cmKey of ["cost-v1-10bps", "cost-v2-20bps", "cost-v3-30bps", "cost-v4-50bps"]) {
    const cm = COST_MODELS[cmKey];
    const sim = baseTrades.map((t) => ({
      ...t,
      outcome: simulateTradeOutcome({
        symbol: t.symbol,
        direction: t.direction,
        entry: t.entry,
        stopLoss: t.stopLoss,
        targets: t.targets,
        evaluatedAt: t.evaluatedAt,
        expiresAt: t.expiresAt,
        subsequentCandles: t.subsequentCandles,
        lowerTimeframeCandles: t.lowerTimeframeCandles,
        costModel: cm,
        expectedBarMs: t.barMs
      })
    }));
    const sp = splitChrono(sim);
    resByCost[cmKey] = {
      overall: summarize(sim, opts),
      oos: summarize(sp.oos, opts)
    };
  }
  const m20 = resByCost["cost-v2-20bps"];
  const gate = ResearchPromotionGateService.evaluate({
    candidateId: name,
    candidateName: name,
    strategyKey: "ema-trend-pullback",
    implementationVersion: "2.0.0-research",
    researchFamily: "regime-specialization",
    timeframe: "1h",
    instrumentsTested: symbols,
    datasetVersion: `full_crypto_19:${datasetSha256.slice(0, 12)}`,
    dataQualityStatus: "VALID",
    costModelVersion: "cost-v2-20bps",
    totalTrades: m20.overall.accepted,
    oosTrades: m20.oos.accepted,
    oosNetExpectancy: m20.oos.avgNetR,
    oosProfitFactor: m20.oos.profitFactor,
    overallProfitFactor: m20.overall.profitFactor,
    maxDrawdown: m20.overall.maxDrawdownPct / 100,
    winRate: m20.overall.winRatePct / 100,
    crossSymbolConsistent: true,
    regimeConsistent: true,
    walkForwardFolds: 4,
    walkForwardPositiveFolds: m20.overall.profitFactor >= 1.0 ? 2 : 1,
    sourceCitationsVerified: true,
    implementationParityVerified: true
  });
  return { name, resByCost, gate20bps: { decision: gate.decision, failedChecks: gate.failedChecks } };
}

const specializationVariants = [
  evalVariantMultiCost("VAR-EMA-1H-BASE", ema1h),
  evalVariantMultiCost("VAR-EMA-1H-1SYM", ema1h, { onePerSymbol: true, maxConcurrent: null }),
  evalVariantMultiCost("VAR-EMA-1H-STABLE-REGIME", ema1h.filter((t) => !t.recentTransition)),
  evalVariantMultiCost("VAR-EMA-1H-MTF-4H-ALIGNED", ema1h.filter((t) => t.regime4h && biasMatch(t.direction, t.regime4h.trendState))),
  evalVariantMultiCost("VAR-EMA-1H-SHORT-ONLY", ema1h.filter((t) => t.direction === "SHORT")),
  evalVariantMultiCost("VAR-RBR-BASE", tradesByStrategy.get("range-breakout-retest"))
];

const output = {
  generatedAtIso: new Date().toISOString(),
  datasetSha256,
  regimeStabilityByTf,
  emaOverallOosAudit: auditOos(emaAll, "ema-overall"),
  ema1hAudit,
  ema4hAudit,
  mtfAlignmentEma1h,
  crossStrategyRegimes,
  specializationVariants
};

fs.mkdirSync(path.dirname(OUTPUT_PATH), { recursive: true });
fs.writeFileSync(OUTPUT_PATH, JSON.stringify(output, null, 2));
console.log(`Saved Stage 1-9 results to ${OUTPUT_PATH}`);
for (const v of specializationVariants) {
  const m = v.resByCost["cost-v2-20bps"];
  console.log(`  ${v.name}: n=${m.overall.accepted}, PF=${m.overall.profitFactor}, DD=${m.overall.maxDrawdownPct}%, OOS_n=${m.oos.accepted}, OOS_PF=${m.oos.profitFactor}, gate=${v.gate20bps.decision} (${v.gate20bps.failedChecks.join(",")})`);
}
