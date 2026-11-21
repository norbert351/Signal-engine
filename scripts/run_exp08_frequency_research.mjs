import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {
  EXP08_FORWARD_EXPERIMENT_ID,
  EXP08_FROZEN_CONFIG_HASH,
  EXP08_FROZEN_SPEC,
  clusterForwardSignals,
  evaluateFrozenExp08OnLatestBar
} from "../packages/core/dist/forward-shadow-engine.js";
import { atr } from "../packages/core/dist/indicators.js";
import { detectMarketRegimeV2 } from "../packages/core/dist/regime-engine-v2.js";
import { simulateTradeOutcome } from "../packages/core/dist/trade-outcome.js";
import { COST_MODELS } from "../packages/core/dist/cost-model.js";
import { simulateClusterAwarePortfolio } from "../packages/core/dist/cluster-risk-engine.js";

const DATASET_PATH =
  "/home/deploy/.gemini/antigravity-cli/brain/9a3de71a-4dbc-400b-92c5-43953cbe9c3a/scratch/extended_crypto_19_dataset_v2.json";
const OUT_DIR = path.resolve("artifacts/exp08-frequency-research");
fs.mkdirSync(OUT_DIR, { recursive: true });

const ACTIVE_SYMBOLS = [
  "ADAUSDT", "APTUSDT", "ARBUSDT", "AVAXUSDT", "BCHUSDT",
  "BNBUSDT", "BTCUSDT", "DOGEUSDT", "DOTUSDT", "ETHUSDT",
  "LINKUSDT", "LTCUSDT", "NEARUSDT", "OPUSDT", "SOLUSDT",
  "SUIUSDT", "TRXUSDT", "UNIUSDT", "XRPUSDT"
];
const HOUR_MS = 3_600_000;
const WEEK_MS = 7 * 24 * HOUR_MS;

const rawBytes = fs.readFileSync(DATASET_PATH);
const datasetSha256 = crypto.createHash("sha256").update(rawBytes).digest("hex");
const rawCandles = JSON.parse(rawBytes.toString("utf-8"));

const bySymTf = new Map();
let tonCount = 0;
for (const c of rawCandles) {
  if (c.symbol === "TONUSDT") {
    tonCount += 1;
    continue;
  }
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

const datasetCoverage = {};
const perSymbolStats = {};
const funnel = {
  totalSymbolBarsEvaluated: 0,
  condTrExpansion: 0,
  condVolZ: 0,
  condMove3Atr: 0,
  condBearishShockBar: 0,
  shockDownEvents: 0,
  stabilizationUnconditional: 0,
  shockDownFollowedByStabilization: 0,
  rejectedAtrOrVolWindow: 0,
  rejectedInvalidRisk: 0,
  rejectedDataQuality: 0,
  rawQualifyingSetups: 0,
  unresolvedOrAmbiguousOutcome: 0,
  eligibleForClusterRisk: 0,
  rejectedByClusterRisk: 0,
  clusterRiskBreakdown: {},
  acceptedCandidates: 0
};

const rawSetups = [];
const btc1h = (bySymTf.get("BTCUSDT:1h") ?? []).sort((a, b) => a.openTime - b.openTime);

for (const sym of ACTIVE_SYMBOLS) {
  const rawArr = bySymTf.get(`${sym}:1h`) ?? [];
  rawArr.sort((a, b) => a.openTime - b.openTime);
  const seenOpen = new Set();
  const valid = [];
  let duplicates = 0;
  let invalidOhlcv = 0;
  for (const c of rawArr) {
    if (!Number.isFinite(c.open) || !Number.isFinite(c.high) || !Number.isFinite(c.low) || !Number.isFinite(c.close) || c.open <= 0 || c.high < c.low || c.close <= 0 || c.volume < 0) {
      invalidOhlcv += 1;
      continue;
    }
    if (seenOpen.has(c.openTime)) {
      duplicates += 1;
      continue;
    }
    seenOpen.add(c.openTime);
    valid.push(c);
  }
  let missingGaps = 0;
  for (let i = 1; i < valid.length; i++) {
    if (valid[i].openTime - valid[i - 1].openTime > HOUR_MS * 1.5) missingGaps += 1;
  }
  const startMs = valid[0]?.openTime ?? 0;
  const endMs = valid[valid.length - 1]?.closeTime ?? 0;
  const spanDays = Number(((endMs - startMs) / (24 * HOUR_MS)).toFixed(2));
  const spanWeeks = Number(((endMs - startMs) / WEEK_MS).toFixed(2));

  datasetCoverage[sym] = {
    candles1h: valid.length,
    candles15m: (bySymTf.get(`${sym}:15m`) ?? []).length,
    startUtc: new Date(startMs).toISOString(),
    endUtc: new Date(endMs).toISOString(),
    spanDays,
    spanWeeks,
    duplicates,
    invalidOhlcv,
    missingGaps
  };

  const atrSeries = atr(valid, EXP08_FROZEN_SPEC.atrPeriod);
  let symEvaluated = 0;
  let symShockDown = 0;
  let symStabilization = 0;
  let symShockThenStab = 0;
  let symRawSetups = 0;

  for (let idx = 21; idx < valid.length; idx++) {
    symEvaluated += 1;
    funnel.totalSymbolBarsEvaluated += 1;
    const curr = valid[idx];
    const prev = valid[idx - 1];
    const prev4 = valid[idx - 4];
    const atrCurr = atrSeries[idx];
    const atrPrev = atrSeries[idx - 1];
    if (!prev4 || !atrCurr || !atrPrev || atrCurr <= 0 || atrPrev <= 0) {
      funnel.rejectedAtrOrVolWindow += 1;
      continue;
    }

    const volSlice = valid.slice(idx - 20, idx).map((b) => b.volume ?? 0);
    const volMean = volSlice.reduce((a, b) => a + b, 0) / volSlice.length;
    const volStd = Math.sqrt(volSlice.reduce((a, b) => a + (b - volMean) ** 2, 0) / volSlice.length);
    const volZPrev = volStd > 0 ? ((prev.volume ?? 0) - volMean) / volStd : 0;
    const prevPrevClose = valid[idx - 2].close;
    const trPrev = Math.max(prev.high - prev.low, Math.abs(prev.high - prevPrevClose), Math.abs(prev.low - prevPrevClose));
    const move3Prev = prev.close - prev4.close;

    const cTr = trPrev >= EXP08_FROZEN_SPEC.trMult * atrPrev;
    const cVol = volZPrev >= EXP08_FROZEN_SPEC.volZMin;
    const cMove = move3Prev <= -EXP08_FROZEN_SPEC.extAtr * atrPrev;
    const cBear = prev.close < prev.open;

    if (cTr) funnel.condTrExpansion += 1;
    if (cVol) funnel.condVolZ += 1;
    if (cMove) funnel.condMove3Atr += 1;
    if (cBear) funnel.condBearishShockBar += 1;

    const isShockDown = cTr && cVol && cMove && cBear;
    const currRange = curr.high - curr.low;
    const prevRange = prev.high - prev.low;
    const isStabilization = curr.close > curr.open && currRange < prevRange;

    if (isShockDown) {
      symShockDown += 1;
      funnel.shockDownEvents += 1;
    }
    if (isStabilization) {
      symStabilization += 1;
      funnel.stabilizationUnconditional += 1;
    }
    if (isShockDown && isStabilization) {
      symShockThenStab += 1;
      funnel.shockDownFollowedByStabilization += 1;

      // Cross-verify against exact frozen detector
      const windowSlice = valid.slice(Math.max(0, idx - 159), idx + 1);
      const res = evaluateFrozenExp08OnLatestBar({
        symbol: sym,
        candles: windowSlice,
        btcCandles: btc1h.filter((b) => b.closeTime <= curr.closeTime).slice(-160),
        configurationHash: EXP08_FROZEN_CONFIG_HASH,
        experimentStartedAtMs: 0,
        nowMs: curr.closeTime + 1000
      });
      if (!res.signal) {
        if (res.skipReason === "INVALID_RISK_DISTANCE") funnel.rejectedInvalidRisk += 1;
        else funnel.rejectedDataQuality += 1;
        continue;
      }
      symRawSetups += 1;
      funnel.rawQualifyingSetups += 1;

      const causalHist = valid.slice(Math.max(0, idx - 119), idx + 1);
      const regCurr = detectMarketRegimeV2({
        instrument: sym,
        timeframe: "1h",
        candles: causalHist,
        evaluationTimestamp: curr.closeTime
      });

      const ltf = bySymTf.get(`${sym}:15m`) ?? [];
      const subsequent = valid.slice(idx + 1, idx + 37);
      const subLtf = ltf.filter((c) => c.openTime > curr.closeTime && c.openTime <= curr.closeTime + 24 * HOUR_MS);
      const outcome = subsequent.length > 0
        ? simulateTradeOutcome({
            symbol: sym,
            direction: "LONG",
            entry: res.signal.entryPrice,
            stopLoss: res.signal.stopLossPrice,
            targets: [res.signal.targetPrice],
            evaluatedAt: curr.closeTime,
            expiresAt: curr.closeTime + 24 * HOUR_MS,
            subsequentCandles: subsequent,
            lowerTimeframeCandles: subLtf,
            costModel: COST_MODELS[EXP08_FROZEN_SPEC.costModel],
            expectedBarMs: HOUR_MS
          })
        : { valid: false, resolved: false, ambiguous: false };

      rawSetups.push({
        signal: res.signal,
        month: new Date(curr.closeTime).toISOString().slice(0, 7),
        trendState: regCurr.trendState,
        volatilityState: regCurr.volatilityState,
        structureState: regCurr.structureState,
        participationState: regCurr.participationState,
        btcLed: res.signal.shockFeatures.btcLedShock,
        outcome
      });
    }
  }

  perSymbolStats[sym] = {
    evaluatedBars: symEvaluated,
    spanWeeks,
    shockDownEvents: symShockDown,
    stabilizationEvents: symStabilization,
    shockThenStab: symShockThenStab,
    rawQualifyingSetups: symRawSetups,
    rawSetupsPerWeek: Number((symRawSetups / spanWeeks).toFixed(4)),
    rawSetupsPer1000Bars: Number(((symRawSetups / symEvaluated) * 1000).toFixed(4)),
    acceptedCandidates: 0,
    acceptedPerWeek: 0
  };
}

// Cluster assignment and cluster-risk simulation
const { eventToClusterId, clusters } = clusterForwardSignals(rawSetups.map((r) => r.signal));
const clusterMap = new Map(clusters.map((c) => [c.clusterId, c]));

const portfolioInputs = [];
for (let i = 0; i < rawSetups.length; i++) {
  const r = rawSetups[i];
  if (!r.outcome.valid || !r.outcome.resolved || r.outcome.ambiguous) {
    funnel.unresolvedOrAmbiguousOutcome += 1;
    continue;
  }
  const cid = eventToClusterId.get(r.signal.eventKey) ?? r.signal.eventKey;
  portfolioInputs.push({
    id: `raw_${i}`,
    symbol: r.signal.symbol,
    strategyKey: "MB-VOLATILITY-01:1h_LONG",
    timeframe: "1h",
    direction: "LONG",
    entryTimestamp: r.outcome.entryTimestamp,
    exitTimestamp: r.outcome.exitTimestamp ?? r.outcome.entryTimestamp + HOUR_MS,
    grossReturnPct: r.outcome.grossReturnPct,
    netReturnPct: r.outcome.netReturnPct,
    realizedR: r.outcome.realizedR,
    netR: r.outcome.netR,
    resolved: r.outcome.resolved,
    ambiguous: r.outcome.ambiguous,
    eventKey: r.signal.eventKey,
    signalKey: r.signal.signalKey,
    clusterId: cid,
    clusterSeverity: clusterMap.get(cid)?.severity ?? "LOW",
    entryAtrPct: r.signal.entryAtrPct,
    btcCorrelation: r.signal.shockFeatures.btcCorrelation60,
    btcLed: r.btcLed,
    month: r.month,
    trendState: r.trendState,
    volatilityState: r.volatilityState,
    structureState: r.structureState,
    participationState: r.participationState
  });
}

funnel.eligibleForClusterRisk = portfolioInputs.length;
const sim = simulateClusterAwarePortfolio(portfolioInputs, {
  initialCapital: 10000,
  baseRiskPerTradePct: EXP08_FROZEN_SPEC.baseRiskPerTradePct,
  maxConcurrentPositions: EXP08_FROZEN_SPEC.maxConcurrentPositions,
  onePerSymbol: EXP08_FROZEN_SPEC.onePerSymbol,
  cooldownAfterConsecutiveLosses: 2,
  cooldownDurationMs: 12 * HOUR_MS,
  maxPerCluster: EXP08_FROZEN_SPEC.maxPerCluster,
  clusterRiskBudgetR: EXP08_FROZEN_SPEC.clusterRiskBudgetR,
  volatilitySizing: {
    enabled: true,
    baselineAtrPct: EXP08_FROZEN_SPEC.baselineAtrPct,
    minScale: EXP08_FROZEN_SPEC.minVolScale,
    maxScale: EXP08_FROZEN_SPEC.maxVolScale
  }
});

funnel.rejectedByClusterRisk = sim.rejectedTrades.length;
funnel.clusterRiskBreakdown = sim.rejectionBreakdown;
funnel.acceptedCandidates = sim.acceptedTrades.length;

for (const a of sim.acceptedTrades) {
  perSymbolStats[a.symbol].acceptedCandidates += 1;
}
for (const sym of ACTIVE_SYMBOLS) {
  perSymbolStats[sym].acceptedPerWeek = Number((perSymbolStats[sym].acceptedCandidates / perSymbolStats[sym].spanWeeks).toFixed(4));
}

function countBy(arr, keyFn) {
  const m = {};
  for (const x of arr) {
    const k = keyFn(x);
    m[k] = (m[k] ?? 0) + 1;
  }
  return m;
}

const btcSpanHours = datasetCoverage["BTCUSDT"].candles1h;
const btcSpanWeeks = datasetCoverage["BTCUSDT"].spanWeeks;
const rawPerHour = Number((funnel.rawQualifyingSetups / btcSpanHours).toFixed(6));
const rawPerWeek = Number((funnel.rawQualifyingSetups / btcSpanWeeks).toFixed(4));
const acceptedPerHour = Number((funnel.acceptedCandidates / btcSpanHours).toFixed(6));
const acceptedPerWeek = Number((funnel.acceptedCandidates / btcSpanWeeks).toFixed(4));

const output = {
  generatedAtUtc: new Date().toISOString(),
  experimentId: EXP08_FORWARD_EXPERIMENT_ID,
  frozenConfigHash: EXP08_FROZEN_CONFIG_HASH,
  dataset: {
    path: DATASET_PATH,
    sha256: datasetSha256,
    totalRawRows: rawCandles.length,
    tonusdtExcludedRows: tonCount,
    symbolsCount: ACTIVE_SYMBOLS.length,
    btcSpanHours,
    btcSpanDays: datasetCoverage["BTCUSDT"].spanDays,
    btcSpanWeeks
  },
  funnel,
  frequencySummary: {
    rawSignalsPerHour: rawPerHour,
    rawSignalsPerWeek: rawPerWeek,
    meanHoursBetweenRawSignals: Number((btcSpanHours / funnel.rawQualifyingSetups).toFixed(2)),
    acceptedCandidatesPerHour: acceptedPerHour,
    acceptedCandidatesPerWeek: acceptedPerWeek,
    meanHoursBetweenAcceptedCandidates: Number((btcSpanHours / funnel.acceptedCandidates).toFixed(2)),
    previouslyReportedRawPerHour: 0.0195,
    reproducible0195: Math.abs(rawPerHour - 0.0195) < 0.0005
  },
  breakdowns: {
    byMonth: {
      raw: countBy(rawSetups, (r) => r.month),
      accepted: countBy(sim.acceptedTrades, (a) => a.month)
    },
    byTrendState: {
      raw: countBy(rawSetups, (r) => r.trendState),
      accepted: countBy(sim.acceptedTrades, (a) => a.trendState)
    },
    byVolatilityState: {
      raw: countBy(rawSetups, (r) => r.volatilityState),
      accepted: countBy(sim.acceptedTrades, (a) => a.volatilityState)
    },
    byStructureState: {
      raw: countBy(rawSetups, (r) => r.structureState),
      accepted: countBy(sim.acceptedTrades, (a) => a.structureState)
    },
    byShockOrigin: {
      raw: countBy(rawSetups, (r) => (r.btcLed ? "BTC_LED" : "NON_BTC_ALT")),
      accepted: countBy(sim.acceptedTrades, (a) => (a.btcLed ? "BTC_LED" : "NON_BTC_ALT"))
    },
    byDirection: {
      raw: { LONG: funnel.rawQualifyingSetups, SHORT: "N/A (frozen 1h_LONG only)" },
      accepted: { LONG: funnel.acceptedCandidates, SHORT: "N/A (frozen 1h_LONG only)" }
    }
  },
  perSymbolStats,
  datasetCoverage
};

fs.writeFileSync(path.join(OUT_DIR, "frequency_analysis.json"), JSON.stringify(output, null, 2));
console.log(JSON.stringify({
  datasetSha256,
  funnel: output.funnel,
  frequencySummary: output.frequencySummary,
  breakdowns: output.breakdowns
}, null, 2));
