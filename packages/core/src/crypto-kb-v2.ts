import { ema, onlyClosedCandles, type Candle, type Direction, type SignalCandidate } from "./index.js";
import { deterministicHexHash } from "./news-intelligence.js";
import type { CryptoKbStrategySpec } from "./crypto-kb-specs.js";
import { computeWilderAtr, findConfirmedSwings } from "./crypto-kb-strategies.js";

function canonicalize(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonicalize);
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(value as Record<string, unknown>).sort()) {
      out[key] = canonicalize((value as Record<string, unknown>)[key]);
    }
    return out;
  }
  return value;
}

function freezeV2(raw: Omit<CryptoKbStrategySpec, "specHash">): CryptoKbStrategySpec {
  const specHash = deterministicHexHash(JSON.stringify(canonicalize(raw))).slice(0, 16);
  return Object.freeze({ ...raw, specHash });
}

const DEFAULT_TP = {
  targetsR: [1.5, 2.0, 3.0] as [number, number, number],
  partialExitPcts: [50, 30, 20] as [number, number, number]
};

export const CRYPTO_KB_V2_SPECS: readonly CryptoKbStrategySpec[] = Object.freeze([
  freezeV2({
    strategyId: "KB-MS-BOS-RETEST-1H-V2",
    version: "2.0.0",
    family: "MARKET_STRUCTURE_BOS_RETEST",
    title: "Market Structure BOS + Retest + 4h Trend Separation (1h, Structure SL 0.5*ATR)",
    timeframe: "1h",
    htfTimeframe: "4h",
    htfConfirmationRule: "4h EMA(20) vs EMA(50) separated by >= 0.75 * ATR_4h(14)",
    directionRules: ["LONG", "SHORT"],
    stopLossMethod: "STRUCTURE_ATR_BUFFER",
    stopLossParams: { atrPeriod: 14, atrMultiplier: 0.5, minStopDistancePct: 0.5, maxStopDistancePct: 6.0 },
    takeProfitRules: DEFAULT_TP,
    invalidation: "Close beyond recent confirmed swing +/- 0.5*ATR(14)",
    cooldownBars: 8,
    maxHoldingBars: 48,
    regimeEligibility: ["TREND_UP", "TREND_DOWN", "EXPANSION"],
    params: { swingLeft: 2, swingRight: 2, bosLookbackBars: 16, retestToleranceAtr: 0.5, htfEmaFast: 20, htfEmaSlow: 50, htfSeparationAtr: 0.75 },
    citations: [
      { sourceId: "wade-fx-setups", page: "pp. 5-25", chunkKey: "wade-fx-setups:p005" },
      { sourceId: "emperorbtc-stop-loss", page: "pp. 1-19", chunkKey: "emperorbtc-stop-loss:p001" }
    ],
    conflictResolutions: ["CONFLICT-SESSION-FILTER-FX-VS-CRYPTO", "CONFLICT-FIXED-PIP-VS-VOLATILITY-SL"]
  }),
  freezeV2({
    strategyId: "KB-MS-BOS-RETEST-1H-ATR-V2",
    version: "2.0.0",
    family: "MARKET_STRUCTURE_BOS_RETEST",
    title: "Market Structure BOS + Retest + 4h Trend Separation (1h, 1.5*ATR SL)",
    timeframe: "1h",
    htfTimeframe: "4h",
    htfConfirmationRule: "4h EMA(20) vs EMA(50) separated by >= 0.75 * ATR_4h(14)",
    directionRules: ["LONG", "SHORT"],
    stopLossMethod: "ATR_MULTIPLE",
    stopLossParams: { atrPeriod: 14, atrMultiplier: 1.5, minStopDistancePct: 0.5, maxStopDistancePct: 6.0 },
    takeProfitRules: DEFAULT_TP,
    invalidation: "Volatility-normalized stop at entry -/+ 1.5*ATR(14)",
    cooldownBars: 8,
    maxHoldingBars: 48,
    regimeEligibility: ["TREND_UP", "TREND_DOWN", "EXPANSION"],
    params: { swingLeft: 2, swingRight: 2, bosLookbackBars: 16, retestToleranceAtr: 0.5, htfEmaFast: 20, htfEmaSlow: 50, htfSeparationAtr: 0.75 },
    citations: [
      { sourceId: "wade-fx-setups", page: "pp. 5-25", chunkKey: "wade-fx-setups:p005" },
      { sourceId: "emperorbtc-stop-loss", page: "pp. 1-19", chunkKey: "emperorbtc-stop-loss:p001" }
    ],
    conflictResolutions: ["CONFLICT-SESSION-FILTER-FX-VS-CRYPTO", "CONFLICT-FIXED-PIP-VS-VOLATILITY-SL"]
  }),
  freezeV2({
    strategyId: "KB-EMP-EMA-PULLBACK-1H-V2",
    version: "2.0.0",
    family: "EMA_PULLBACK_AND_EMP_DAY",
    title: "EmperorBTC EMA(21) Pullback + 4h Trend Separation (1h, 1.5*ATR SL)",
    timeframe: "1h",
    htfTimeframe: "4h",
    htfConfirmationRule: "4h EMA(21) vs EMA(55) separated by >= 0.75 * ATR_4h(14)",
    directionRules: ["LONG", "SHORT"],
    stopLossMethod: "ATR_MULTIPLE",
    stopLossParams: { atrPeriod: 14, atrMultiplier: 1.5, minStopDistancePct: 0.5, maxStopDistancePct: 6.0 },
    takeProfitRules: DEFAULT_TP,
    invalidation: "Volatility-normalized stop at entry -/+ 1.5*ATR(14)",
    cooldownBars: 8,
    maxHoldingBars: 48,
    regimeEligibility: ["TREND_UP", "TREND_DOWN"],
    params: { emaFast: 21, emaSlow: 55, pullbackTouchAtr: 0.35, htfSeparationAtr: 0.75 },
    citations: [
      { sourceId: "emperorbtc-stop-loss", page: "pp. 1-19", chunkKey: "emperorbtc-stop-loss:p001" },
      { sourceId: "emperorbtc-manual", page: "pp. 142-149", chunkKey: "emperorbtc-manual:p142" }
    ],
    conflictResolutions: ["CONFLICT-SESSION-FILTER-FX-VS-CRYPTO", "CONFLICT-FIXED-PIP-VS-VOLATILITY-SL"]
  }),
  freezeV2({
    strategyId: "KB-OB-FVG-CHOCH-1H-V2",
    version: "2.0.0",
    family: "ORDER_BLOCK_FVG_MITIGATION",
    title: "SMC OB/FVG Mitigation + ChoCH + 4h Trend Separation (1h, 1.2*ATR Impulse)",
    timeframe: "1h",
    htfTimeframe: "4h",
    htfConfirmationRule: "4h EMA(20) vs EMA(50) separated by >= 0.75 * ATR_4h(14)",
    directionRules: ["LONG", "SHORT"],
    stopLossMethod: "STRUCTURE_ATR_BUFFER",
    stopLossParams: { atrPeriod: 14, atrMultiplier: 0.5, minStopDistancePct: 0.5, maxStopDistancePct: 6.0 },
    takeProfitRules: DEFAULT_TP,
    invalidation: "Close beyond mitigated OB/FVG zone extreme +/- 0.5*ATR(14)",
    cooldownBars: 8,
    maxHoldingBars: 48,
    regimeEligibility: ["TREND_UP", "TREND_DOWN"],
    params: { obLookbackBars: 24, chochWindowBars: 6, minImpulseAtr: 1.2, htfEmaFast: 20, htfEmaSlow: 50, htfSeparationAtr: 0.75 },
    citations: [{ sourceId: "smart-money-concepts", page: "pp. 42-55", chunkKey: "smart-money-concepts:p042" }],
    conflictResolutions: ["CONFLICT-OB-DEFINITION-SMC-VS-WADE", "CONFLICT-SESSION-FILTER-FX-VS-CRYPTO", "CONFLICT-FIXED-PIP-VS-VOLATILITY-SL"]
  })
]);

function round8(x: number): number {
  return Math.round(x * 1e8) / 1e8;
}

function getHtfSeparatedBias(htf: Candle[], fastP: number, slowP: number, sepAtr: number): Direction | null {
  if (htf.length < slowP + 5) return null;
  const htfAtr = computeWilderAtr(htf, 14);
  if (htfAtr <= 0) return null;
  const closes = htf.map((c) => c.close);
  const f = ema(closes, fastP);
  const s = ema(closes, slowP);
  if (f.length === 0 || s.length === 0) return null;
  const diff = f[f.length - 1]! - s[s.length - 1]!;
  if (diff >= sepAtr * htfAtr) return "LONG";
  if (-diff >= sepAtr * htfAtr) return "SHORT";
  return null;
}

function buildV2Candidate(
  spec: CryptoKbStrategySpec,
  direction: Direction,
  entry: number,
  rawStop: number,
  atrVal: number,
  rationale: string[],
  evidence: Record<string, number | string | boolean>
): SignalCandidate | null {
  if (!Number.isFinite(entry) || !Number.isFinite(rawStop) || entry <= 0 || rawStop <= 0) return null;
  const stopLoss =
    spec.stopLossMethod === "ATR_MULTIPLE"
      ? direction === "LONG"
        ? entry - spec.stopLossParams.atrMultiplier * atrVal
        : entry + spec.stopLossParams.atrMultiplier * atrVal
      : rawStop;
  if (direction === "LONG" && stopLoss >= entry) return null;
  if (direction === "SHORT" && stopLoss <= entry) return null;
  const risk = Math.abs(entry - stopLoss);
  const stopPct = (risk / entry) * 100;
  if (stopPct < spec.stopLossParams.minStopDistancePct || stopPct > spec.stopLossParams.maxStopDistancePct) return null;
  const targets = spec.takeProfitRules.targetsR.map((r) => round8(direction === "LONG" ? entry + r * risk : entry - r * risk));
  return {
    direction,
    entry: round8(entry),
    stopLoss: round8(stopLoss),
    targets,
    timeframe: spec.timeframe,
    rationale,
    invalidation: [spec.invalidation],
    evidence: { ...evidence, strategyId: spec.strategyId, specHash: spec.specHash }
  };
}

export function evaluateCryptoKbV2Strategy(
  strategyId: string,
  entryRaw: Candle[],
  htfRaw: Candle[] = []
): SignalCandidate | null {
  const spec = CRYPTO_KB_V2_SPECS.find((s) => s.strategyId === strategyId);
  if (!spec) throw new Error(`Unknown v2 strategy: ${strategyId}`);
  const entry = onlyClosedCandles(entryRaw);
  if (entry.length < 60) return null;
  const lastClose = entry[entry.length - 1]!.closeTime;
  const htf = onlyClosedCandles(htfRaw).filter((c) => c.closeTime <= lastClose);
  const atrVal = computeWilderAtr(entry, spec.stopLossParams.atrPeriod);
  if (atrVal <= 0) return null;

  const sepAtr = Number(spec.params.htfSeparationAtr ?? 0.75);
  const fastP = Number(spec.params.htfEmaFast ?? spec.params.emaFast ?? 20);
  const slowP = Number(spec.params.htfEmaSlow ?? spec.params.emaSlow ?? 50);
  const htfBias = getHtfSeparatedBias(htf, fastP, slowP, sepAtr);
  if (!htfBias) return null;

  const last = entry[entry.length - 1]!;
  const prev = entry[entry.length - 2]!;
  const buf = spec.stopLossParams.atrMultiplier * atrVal;

  if (strategyId === "KB-MS-BOS-RETEST-1H-V2" || strategyId === "KB-MS-BOS-RETEST-1H-ATR-V2") {
    const hist = entry.slice(-60);
    const { highs, lows } = findConfirmedSwings(hist.slice(0, -1), 2, 2);
    if (highs.length < 2 || lows.length < 2) return null;
    const tol = 0.5 * atrVal;
    if (htfBias === "LONG") {
      const brokenHigh = highs[highs.length - 2]!;
      const recentLow = lows[lows.length - 1]!;
      let hasBos = false;
      for (let i = Math.max(brokenHigh.index + 1, hist.length - 17); i < hist.length - 1; i++) {
        if (hist[i]!.close > brokenHigh.price) { hasBos = true; break; }
      }
      if (hasBos && last.low <= brokenHigh.price + tol && last.low >= brokenHigh.price - tol && last.close > brokenHigh.price && last.close > last.open && prev.close >= brokenHigh.price - tol) {
        return buildV2Candidate(spec, "LONG", last.close, Math.min(recentLow.price, last.low) - buf, atrVal, ["4h separated uptrend", "BOS + retest reclaim"], { bosLevel: brokenHigh.price });
      }
    } else {
      const brokenLow = lows[lows.length - 2]!;
      const recentHigh = highs[highs.length - 1]!;
      let hasBos = false;
      for (let i = Math.max(brokenLow.index + 1, hist.length - 17); i < hist.length - 1; i++) {
        if (hist[i]!.close < brokenLow.price) { hasBos = true; break; }
      }
      if (hasBos && last.high >= brokenLow.price - tol && last.high <= brokenLow.price + tol && last.close < brokenLow.price && last.close < last.open && prev.close <= brokenLow.price + tol) {
        return buildV2Candidate(spec, "SHORT", last.close, Math.max(recentHigh.price, last.high) + buf, atrVal, ["4h separated downtrend", "BOS + retest reclaim"], { bosLevel: brokenLow.price });
      }
    }
    return null;
  }

  if (strategyId === "KB-EMP-EMA-PULLBACK-1H-V2") {
    const closes = entry.map((c) => c.close);
    const eFast = ema(closes, 21);
    const eSlow = ema(closes, 55);
    if (eFast.length < 2 || eSlow.length < 2) return null;
    const fNow = eFast[eFast.length - 1]!;
    const sNow = eSlow[eSlow.length - 1]!;
    const touch = 0.35 * atrVal;
    if (htfBias === "LONG" && fNow > sNow && last.low <= fNow + touch && last.close > fNow && last.close > last.open) {
      return buildV2Candidate(spec, "LONG", last.close, last.close - 1.5 * atrVal, atrVal, ["4h separated uptrend", "EMA21 pullback & reclaim", "1.5*ATR stop"], { ema21: fNow });
    }
    if (htfBias === "SHORT" && fNow < sNow && last.high >= fNow - touch && last.close < fNow && last.close < last.open) {
      return buildV2Candidate(spec, "SHORT", last.close, last.close + 1.5 * atrVal, atrVal, ["4h separated downtrend", "EMA21 pullback & reclaim", "1.5*ATR stop"], { ema21: fNow });
    }
    return null;
  }

  if (strategyId === "KB-OB-FVG-CHOCH-1H-V2") {
    const hist = entry.slice(-34);
    const minImp = Number(spec.params.minImpulseAtr ?? 1.2) * atrVal;
    const chochWin = Number(spec.params.chochWindowBars ?? 6);
    if (htfBias === "LONG") {
      for (let i = hist.length - chochWin - 3; i >= 2; i--) {
        const ob = hist[i]!, c1 = hist[i + 1]!, c2 = hist[i + 2]!;
        if (ob.close < ob.open && c2.low > ob.high && c1.close - c1.open >= minImp) {
          let tapIdx = -1;
          for (let k = Math.max(i + 3, hist.length - chochWin); k < hist.length - 1; k++) {
            if (hist[k]!.low <= ob.high && hist[k]!.close >= ob.low) { tapIdx = k; break; }
          }
          if (tapIdx !== -1 && last.close > prev.high && last.close > last.open) {
            let zl = ob.low;
            for (let k = tapIdx; k < hist.length; k++) zl = Math.min(zl, hist[k]!.low);
            return buildV2Candidate(spec, "LONG", last.close, zl - buf, atrVal, ["4h separated uptrend", "1.2*ATR FVG/OB mitigated + ChoCH"], { obLow: ob.low });
          }
          break;
        }
      }
    } else {
      for (let i = hist.length - chochWin - 3; i >= 2; i--) {
        const ob = hist[i]!, c1 = hist[i + 1]!, c2 = hist[i + 2]!;
        if (ob.close > ob.open && c2.high < ob.low && c1.open - c1.close >= minImp) {
          let tapIdx = -1;
          for (let k = Math.max(i + 3, hist.length - chochWin); k < hist.length - 1; k++) {
            if (hist[k]!.high >= ob.low && hist[k]!.close <= ob.high) { tapIdx = k; break; }
          }
          if (tapIdx !== -1 && last.close < prev.low && last.close < last.open) {
            let zh = ob.high;
            for (let k = tapIdx; k < hist.length; k++) zh = Math.max(zh, hist[k]!.high);
            return buildV2Candidate(spec, "SHORT", last.close, zh + buf, atrVal, ["4h separated downtrend", "1.2*ATR FVG/OB mitigated + ChoCH"], { obHigh: ob.high });
          }
          break;
        }
      }
    }
    return null;
  }

  return null;
}
