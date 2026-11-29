import type { Candle, Direction, SignalCandidate } from "./index.js";
import { ema, onlyClosedCandles } from "./index.js";
import { getCryptoKbSpec, type CryptoKbStrategySpec } from "./crypto-kb-specs.js";

export type SwingPoint = { index: number; price: number; closeTime: number };

export function computeWilderAtr(candles: Candle[], period = 14): number {
  if (candles.length < period + 1) return 0;
  const trs: number[] = [];
  for (let i = 1; i < candles.length; i++) {
    const h = candles[i]!.high;
    const l = candles[i]!.low;
    const pc = candles[i - 1]!.close;
    trs.push(Math.max(h - l, Math.abs(h - pc), Math.abs(l - pc)));
  }
  let cur = trs.slice(0, period).reduce((a, b) => a + b, 0) / period;
  for (let i = period; i < trs.length; i++) {
    cur = (cur * (period - 1) + trs[i]!) / period;
  }
  return cur;
}

export function computeWilderRsi(closes: number[], period = 14): number[] {
  if (closes.length < period + 1) return [];
  const gains: number[] = [];
  const losses: number[] = [];
  for (let i = 1; i < closes.length; i++) {
    const d = closes[i]! - closes[i - 1]!;
    gains.push(d > 0 ? d : 0);
    losses.push(d < 0 ? -d : 0);
  }
  let avgGain = gains.slice(0, period).reduce((a, b) => a + b, 0) / period;
  let avgLoss = losses.slice(0, period).reduce((a, b) => a + b, 0) / period;
  const out: number[] = [];
  const toRsi = (g: number, l: number) => (l === 0 ? 100 : g === 0 ? 0 : 100 - 100 / (1 + g / l));
  out.push(toRsi(avgGain, avgLoss));
  for (let i = period; i < gains.length; i++) {
    avgGain = (avgGain * (period - 1) + gains[i]!) / period;
    avgLoss = (avgLoss * (period - 1) + losses[i]!) / period;
    out.push(toRsi(avgGain, avgLoss));
  }
  return out;
}

export function findConfirmedSwings(
  candles: Candle[],
  left = 2,
  right = 2
): { highs: SwingPoint[]; lows: SwingPoint[] } {
  const highs: SwingPoint[] = [];
  const lows: SwingPoint[] = [];
  const end = candles.length - right;
  for (let i = left; i < end; i++) {
    const hi = candles[i]!.high;
    const lo = candles[i]!.low;
    let isHigh = true;
    let isLow = true;
    for (let j = i - left; j <= i + right; j++) {
      if (j === i) continue;
      if (candles[j]!.high >= hi) isHigh = false;
      if (candles[j]!.low <= lo) isLow = false;
    }
    if (isHigh) highs.push({ index: i, price: hi, closeTime: candles[i]!.closeTime });
    if (isLow) lows.push({ index: i, price: lo, closeTime: candles[i]!.closeTime });
  }
  return { highs, lows };
}

function getHtfBias(htfCandles: Candle[], fastPeriod = 20, slowPeriod = 50): Direction | null {
  if (htfCandles.length < slowPeriod + 2) return null;
  const closes = htfCandles.map((c) => c.close);
  const f = ema(closes, fastPeriod);
  const s = ema(closes, slowPeriod);
  if (f.length === 0 || s.length === 0) return null;
  const fLast = f[f.length - 1]!;
  const sLast = s[s.length - 1]!;
  if (fLast > sLast) return "LONG";
  if (fLast < sLast) return "SHORT";
  return null;
}

function utcDateKey(ms: number): string {
  const d = new Date(ms);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function round8(x: number): number {
  return Math.round(x * 1e8) / 1e8;
}

function buildCandidate(
  spec: CryptoKbStrategySpec,
  direction: Direction,
  entry: number,
  rawStop: number,
  atrVal: number,
  rationale: string[],
  evidence: Record<string, number | string | boolean>
): SignalCandidate | null {
  if (!Number.isFinite(entry) || !Number.isFinite(rawStop) || entry <= 0 || rawStop <= 0) return null;
  let stopLoss = rawStop;
  if (spec.stopLossMethod === "ATR_MULTIPLE") {
    stopLoss = direction === "LONG" ? entry - spec.stopLossParams.atrMultiplier * atrVal : entry + spec.stopLossParams.atrMultiplier * atrVal;
  }
  if (direction === "LONG" && stopLoss >= entry) return null;
  if (direction === "SHORT" && stopLoss <= entry) return null;
  const risk = Math.abs(entry - stopLoss);
  const stopPct = (risk / entry) * 100;
  if (stopPct < spec.stopLossParams.minStopDistancePct || stopPct > spec.stopLossParams.maxStopDistancePct) {
    return null;
  }
  const targets = spec.takeProfitRules.targetsR.map((r) =>
    round8(direction === "LONG" ? entry + r * risk : entry - r * risk)
  );
  return {
    direction,
    entry: round8(entry),
    stopLoss: round8(stopLoss),
    targets,
    timeframe: spec.timeframe,
    rationale,
    invalidation: [spec.invalidation],
    evidence: {
      ...evidence,
      strategyId: spec.strategyId,
      specHash: spec.specHash,
      stopPct: Math.round(stopPct * 10000) / 10000
    }
  };
}

function evalMsBosRetest(spec: CryptoKbStrategySpec, entry: Candle[], htf: Candle[], atrVal: number): SignalCandidate | null {
  if (entry.length < 40) return null;
  const htfBias = getHtfBias(htf, Number(spec.params.htfEmaFast ?? 20), Number(spec.params.htfEmaSlow ?? 50));
  if (!htfBias) return null;

  const lr = Number(spec.params.swingLeft ?? 2);
  const lookback = Number(spec.params.bosLookbackBars ?? 16);
  const tol = Number(spec.params.retestToleranceAtr ?? 0.5) * atrVal;
  const buf = spec.stopLossParams.atrMultiplier * atrVal;

  const hist = entry.slice(-60);
  const last = hist[hist.length - 1]!;
  const prev = hist[hist.length - 2]!;
  const { highs, lows } = findConfirmedSwings(hist.slice(0, -1), lr, lr);
  if (highs.length < 2 || lows.length < 2) return null;

  if (htfBias === "LONG") {
    const brokenHigh = highs[highs.length - 2]!;
    const recentLow = lows[lows.length - 1]!;
    let bosIdx = -1;
    const scanStart = Math.max(brokenHigh.index + 1, hist.length - 1 - lookback);
    for (let i = scanStart; i < hist.length - 1; i++) {
      if (hist[i]!.close > brokenHigh.price) {
        bosIdx = i;
        break;
      }
    }
    if (bosIdx === -1) return null;
    const touchedRetest = last.low <= brokenHigh.price + tol && last.low >= brokenHigh.price - tol;
    const reclaimed = last.close > brokenHigh.price && last.close > last.open && prev.close >= brokenHigh.price - tol;
    if (touchedRetest && reclaimed) {
      return buildCandidate(
        spec,
        "LONG",
        last.close,
        Math.min(recentLow.price, last.low) - buf,
        atrVal,
        ["HTF EMA20 > EMA50 aligned", "Confirmed BOS above prior swing high", "Pullback retest & bullish reclaim"],
        { bosLevel: brokenHigh.price }
      );
    }
  } else {
    const brokenLow = lows[lows.length - 2]!;
    const recentHigh = highs[highs.length - 1]!;
    let bosIdx = -1;
    const scanStart = Math.max(brokenLow.index + 1, hist.length - 1 - lookback);
    for (let i = scanStart; i < hist.length - 1; i++) {
      if (hist[i]!.close < brokenLow.price) {
        bosIdx = i;
        break;
      }
    }
    if (bosIdx === -1) return null;
    const touchedRetest = last.high >= brokenLow.price - tol && last.high <= brokenLow.price + tol;
    const reclaimed = last.close < brokenLow.price && last.close < last.open && prev.close <= brokenLow.price + tol;
    if (touchedRetest && reclaimed) {
      return buildCandidate(
        spec,
        "SHORT",
        last.close,
        Math.max(recentHigh.price, last.high) + buf,
        atrVal,
        ["HTF EMA20 < EMA50 aligned", "Confirmed BOS below prior swing low", "Pullback retest & bearish reclaim"],
        { bosLevel: brokenLow.price }
      );
    }
  }
  return null;
}

function evalSweepBms(spec: CryptoKbStrategySpec, entry: Candle[], _htf: Candle[], atrVal: number): SignalCandidate | null {
  if (entry.length < 40) return null;
  const lr = Number(spec.params.swingLeft ?? 2);
  const bmsWindow = Number(spec.params.bmsWindow ?? 8);
  const buf = spec.stopLossParams.atrMultiplier * atrVal;

  const hist = entry.slice(-60);
  const last = hist[hist.length - 1]!;
  const { highs, lows } = findConfirmedSwings(hist.slice(0, -1), lr, lr);
  if (highs.length < 2 || lows.length < 2) return null;

  const n = hist.length;
  const startScan = Math.max(lr + 2, n - 1 - bmsWindow);

  // LONG: sweep of prior confirmed swing low, then last bar closes above most recent confirmed swing high
  const refLow = lows[lows.length - 2]!;
  const refHigh = highs[highs.length - 1]!;
  for (let idx = startScan; idx < n - 1; idx++) {
    const b = hist[idx]!;
    if (idx > refLow.index && b.low < refLow.price && b.close > refLow.price) {
      if (last.close > refHigh.price && refHigh.index >= refLow.index) {
        let sweepLow = b.low;
        for (let k = idx; k < n; k++) sweepLow = Math.min(sweepLow, hist[k]!.low);
        return buildCandidate(
          spec,
          "LONG",
          last.close,
          sweepLow - buf,
          atrVal,
          ["Confirmed swing low liquidity sweep", "Bullish BMS close above internal swing high"],
          { sweptLevel: refLow.price, bmsLevel: refHigh.price }
        );
      }
    }
  }

  // SHORT: sweep of prior confirmed swing high, then last bar closes below most recent confirmed swing low
  const refHigh2 = highs[highs.length - 2]!;
  const refLow2 = lows[lows.length - 1]!;
  for (let idx = startScan; idx < n - 1; idx++) {
    const b = hist[idx]!;
    if (idx > refHigh2.index && b.high > refHigh2.price && b.close < refHigh2.price) {
      if (last.close < refLow2.price && refLow2.index >= refHigh2.index) {
        let sweepHigh = b.high;
        for (let k = idx; k < n; k++) sweepHigh = Math.max(sweepHigh, hist[k]!.high);
        return buildCandidate(
          spec,
          "SHORT",
          last.close,
          sweepHigh + buf,
          atrVal,
          ["Confirmed swing high liquidity sweep", "Bearish BMS close below internal swing low"],
          { sweptLevel: refHigh2.price, bmsLevel: refLow2.price }
        );
      }
    }
  }
  return null;
}

function evalObRtoDirect(spec: CryptoKbStrategySpec, entry: Candle[], htf: Candle[], atrVal: number): SignalCandidate | null {
  if (entry.length < 40) return null;
  const htfBias = getHtfBias(htf, Number(spec.params.htfEmaFast ?? 20), Number(spec.params.htfEmaSlow ?? 50));
  if (!htfBias) return null;

  const lookback = Number(spec.params.obLookbackBars ?? 24);
  const buf = spec.stopLossParams.atrMultiplier * atrVal;
  const hist = entry.slice(-(lookback + 10));
  const last = hist[hist.length - 1]!;

  if (htfBias === "LONG") {
    for (let i = hist.length - 4; i >= 2; i--) {
      const ob = hist[i]!;
      const c1 = hist[i + 1]!;
      const c2 = hist[i + 2]!;
      const isBullOb = ob.close < ob.open;
      const hasFvg = c2.low > ob.high;
      const impulsive = c1.close > c1.open && c1.close - c1.open >= 0.8 * atrVal;
      if (isBullOb && hasFvg && impulsive) {
        const tapped = last.low <= ob.high && last.low >= ob.low - 0.1 * atrVal;
        if (tapped && last.close > ob.low && last.close > last.open) {
          return buildCandidate(
            spec,
            "LONG",
            last.close,
            ob.low - buf,
            atrVal,
            ["HTF bullish trend", "Unmitigated bullish Order Block + FVG", "Direct Wade RTO tap & bullish close"],
            { obHigh: ob.high, obLow: ob.low }
          );
        }
        break;
      }
    }
  } else {
    for (let i = hist.length - 4; i >= 2; i--) {
      const ob = hist[i]!;
      const c1 = hist[i + 1]!;
      const c2 = hist[i + 2]!;
      const isBearOb = ob.close > ob.open;
      const hasFvg = c2.high < ob.low;
      const impulsive = c1.close < c1.open && c1.open - c1.close >= 0.8 * atrVal;
      if (isBearOb && hasFvg && impulsive) {
        const tapped = last.high >= ob.low && last.high <= ob.high + 0.1 * atrVal;
        if (tapped && last.close < ob.high && last.close < last.open) {
          return buildCandidate(
            spec,
            "SHORT",
            last.close,
            ob.high + buf,
            atrVal,
            ["HTF bearish trend", "Unmitigated bearish Order Block + FVG", "Direct Wade RTO tap & bearish close"],
            { obHigh: ob.high, obLow: ob.low }
          );
        }
        break;
      }
    }
  }
  return null;
}

function evalObFvgChoch(spec: CryptoKbStrategySpec, entry: Candle[], htf: Candle[], atrVal: number): SignalCandidate | null {
  if (entry.length < 40) return null;
  const htfBias = getHtfBias(htf, Number(spec.params.htfEmaFast ?? 20), Number(spec.params.htfEmaSlow ?? 50));
  if (!htfBias) return null;

  const lookback = Number(spec.params.obLookbackBars ?? 24);
  const chochWin = Number(spec.params.chochWindowBars ?? 6);
  const buf = spec.stopLossParams.atrMultiplier * atrVal;
  const hist = entry.slice(-(lookback + 10));
  const last = hist[hist.length - 1]!;
  const prev = hist[hist.length - 2]!;

  if (htfBias === "LONG") {
    for (let i = hist.length - chochWin - 3; i >= 2; i--) {
      const ob = hist[i]!;
      const c1 = hist[i + 1]!;
      const c2 = hist[i + 2]!;
      if (ob.close < ob.open && c2.low > ob.high && c1.close - c1.open >= 0.8 * atrVal) {
        let tapIdx = -1;
        for (let k = Math.max(i + 3, hist.length - chochWin); k < hist.length - 1; k++) {
          if (hist[k]!.low <= ob.high && hist[k]!.close >= ob.low) {
            tapIdx = k;
            break;
          }
        }
        if (tapIdx !== -1 && last.close > prev.high && last.close > last.open) {
          let zoneLow = ob.low;
          for (let k = tapIdx; k < hist.length; k++) zoneLow = Math.min(zoneLow, hist[k]!.low);
          return buildCandidate(
            spec,
            "LONG",
            last.close,
            zoneLow - buf,
            atrVal,
            ["HTF bullish trend", "SMC OB/FVG mitigated", "LTF bullish ChoCH close confirmation"],
            { obLow: ob.low, tapIdx }
          );
        }
        break;
      }
    }
  } else {
    for (let i = hist.length - chochWin - 3; i >= 2; i--) {
      const ob = hist[i]!;
      const c1 = hist[i + 1]!;
      const c2 = hist[i + 2]!;
      if (ob.close > ob.open && c2.high < ob.low && c1.open - c1.close >= 0.8 * atrVal) {
        let tapIdx = -1;
        for (let k = Math.max(i + 3, hist.length - chochWin); k < hist.length - 1; k++) {
          if (hist[k]!.high >= ob.low && hist[k]!.close <= ob.high) {
            tapIdx = k;
            break;
          }
        }
        if (tapIdx !== -1 && last.close < prev.low && last.close < last.open) {
          let zoneHigh = ob.high;
          for (let k = tapIdx; k < hist.length; k++) zoneHigh = Math.max(zoneHigh, hist[k]!.high);
          return buildCandidate(
            spec,
            "SHORT",
            last.close,
            zoneHigh + buf,
            atrVal,
            ["HTF bearish trend", "SMC OB/FVG mitigated", "LTF bearish ChoCH close confirmation"],
            { obHigh: ob.high, tapIdx }
          );
        }
        break;
      }
    }
  }
  return null;
}

function evalCtbSrPinOrEngulf(
  spec: CryptoKbStrategySpec,
  entry: Candle[],
  htf: Candle[],
  atrVal: number,
  mode: "PIN" | "ENGULF"
): SignalCandidate | null {
  if (entry.length < 60) return null;
  const emaFastP = Number(spec.params.emaFast ?? 20);
  const emaSlowP = Number(spec.params.emaSlow ?? 50);
  const closes = entry.map((c) => c.close);
  const eFast = ema(closes, emaFastP);
  const eSlow = ema(closes, emaSlowP);
  if (eFast.length === 0 || eSlow.length === 0) return null;
  const entryBias: Direction | null =
    eFast[eFast.length - 1]! > eSlow[eSlow.length - 1]!
      ? "LONG"
      : eFast[eFast.length - 1]! < eSlow[eSlow.length - 1]!
        ? "SHORT"
        : null;
  if (!entryBias) return null;

  const htfBias = getHtfBias(htf, emaFastP, emaSlowP);
  if (htfBias && htfBias !== entryBias) return null;

  const srLookback = Number(spec.params.srLookback ?? 60);
  const srTouch = Number(spec.params.srTouchAtr ?? 0.5) * atrVal;
  const buf = spec.stopLossParams.atrMultiplier * atrVal;
  const wickRatio = Number(spec.params.pinWickRatio ?? 2.0);
  const oppRatio = Number(spec.params.oppositeWickMaxRatio ?? 0.5);

  const hist = entry.slice(-srLookback, -1);
  const { highs, lows } = findConfirmedSwings(hist, 2, 2);
  const last = entry[entry.length - 1]!;
  const prior = entry[entry.length - 2]!;
  const rng = last.high - last.low;
  if (rng <= 0) return null;
  const body = Math.abs(last.close - last.open);
  const upperWick = last.high - Math.max(last.open, last.close);
  const lowerWick = Math.min(last.open, last.close) - last.low;

  if (entryBias === "LONG") {
    const nearSr = lows.slice(-6).some((s) => Math.abs(last.low - s.price) <= srTouch || Math.abs(last.close - s.price) <= srTouch);
    if (!nearSr) return null;
    if (mode === "PIN") {
      const pin = body > 0 && lowerWick >= wickRatio * body && upperWick <= oppRatio * body && Math.min(last.open, last.close) >= last.low + rng * (2 / 3);
      if (!pin) return null;
      return buildCandidate(spec, "LONG", last.close, last.low - buf, atrVal, ["EMA20>EMA50 trend aligned", "Confirmed S/R touch", "Bullish Pin Bar"], { pattern: "pin_bar" });
    }
    const engulf = last.close > last.open && prior.close < prior.open && last.close >= prior.open && last.open <= prior.close;
    if (!engulf) return null;
    return buildCandidate(spec, "LONG", last.close, Math.min(last.low, prior.low) - buf, atrVal, ["EMA20>EMA50 trend aligned", "Confirmed S/R touch", "Bullish Engulfing"], { pattern: "bullish_engulfing" });
  } else {
    const nearSr = highs.slice(-6).some((s) => Math.abs(last.high - s.price) <= srTouch || Math.abs(last.close - s.price) <= srTouch);
    if (!nearSr) return null;
    if (mode === "PIN") {
      const pin = body > 0 && upperWick >= wickRatio * body && lowerWick <= oppRatio * body && Math.max(last.open, last.close) <= last.high - rng * (2 / 3);
      if (!pin) return null;
      return buildCandidate(spec, "SHORT", last.close, last.high + buf, atrVal, ["EMA20<EMA50 trend aligned", "Confirmed S/R touch", "Bearish Pin Bar"], { pattern: "shooting_star" });
    }
    const engulf = last.close < last.open && prior.close > prior.open && last.close <= prior.open && last.open >= prior.close;
    if (!engulf) return null;
    return buildCandidate(spec, "SHORT", last.close, Math.max(last.high, prior.high) + buf, atrVal, ["EMA20<EMA50 trend aligned", "Confirmed S/R touch", "Bearish Engulfing"], { pattern: "bearish_engulfing" });
  }
}

function evalRaynerStageRev(spec: CryptoKbStrategySpec, entry: Candle[], htf: Candle[], atrVal: number): SignalCandidate | null {
  const baseBars = Number(spec.params.baseBars ?? 8);
  const maxBaseAtr = Number(spec.params.maxBaseRangeAtr ?? 3.0);
  const rsiPeriod = Number(spec.params.rsiPeriod ?? 14);
  const rsiLongMin = Number(spec.params.rsiLongMin ?? 52);
  const rsiShortMax = Number(spec.params.rsiShortMax ?? 48);
  const htfTouchMult = Number(spec.params.htfSrTouchAtr ?? 0.75);
  const buf = spec.stopLossParams.atrMultiplier * atrVal;

  if (entry.length < Math.max(40, baseBars + 10) || htf.length < 30) return null;
  const htfAtr = computeWilderAtr(htf, 14);
  if (htfAtr <= 0) return null;

  const htfSwings = findConfirmedSwings(htf.slice(-80), 2, 2);
  const rsiArr = computeWilderRsi(entry.map((c) => c.close), rsiPeriod);
  if (rsiArr.length === 0) return null;
  const rsiNow = rsiArr[rsiArr.length - 1]!;

  const last = entry[entry.length - 1]!;
  const base = entry.slice(-(baseBars + 1), -1);
  const baseHigh = Math.max(...base.map((b) => b.high));
  const baseLow = Math.min(...base.map((b) => b.low));
  if (baseHigh - baseLow > maxBaseAtr * atrVal) return null;

  const nearHtfLow = htfSwings.lows.slice(-6).some((s) => Math.abs(baseLow - s.price) <= htfTouchMult * htfAtr);
  if (nearHtfLow && last.close > baseHigh && rsiNow >= rsiLongMin) {
    return buildCandidate(
      spec,
      "LONG",
      last.close,
      baseLow - buf,
      atrVal,
      ["HTF major support zone", `Stage 1 accumulation (${baseBars} bars)`, "Breakout close + RSI momentum"],
      { baseHigh, baseLow, rsi: Math.round(rsiNow * 100) / 100 }
    );
  }

  const nearHtfHigh = htfSwings.highs.slice(-6).some((s) => Math.abs(baseHigh - s.price) <= htfTouchMult * htfAtr);
  if (nearHtfHigh && last.close < baseLow && rsiNow <= rsiShortMax) {
    return buildCandidate(
      spec,
      "SHORT",
      last.close,
      baseHigh + buf,
      atrVal,
      ["HTF major resistance zone", `Stage 3 distribution (${baseBars} bars)`, "Breakdown close + RSI momentum"],
      { baseHigh, baseLow, rsi: Math.round(rsiNow * 100) / 100 }
    );
  }
  return null;
}

function evalEmpEmaPullback(spec: CryptoKbStrategySpec, entry: Candle[], htf: Candle[], atrVal: number): SignalCandidate | null {
  const fastP = Number(spec.params.emaFast ?? 21);
  const slowP = Number(spec.params.emaSlow ?? 55);
  const touchAtr = Number(spec.params.pullbackTouchAtr ?? 0.35);
  const swingBars = Number(spec.params.swingLookbackBars ?? 5);
  const buf = spec.stopLossParams.atrMultiplier * atrVal;

  if (entry.length < slowP + 5 || htf.length < slowP + 5) return null;
  const htfBias = getHtfBias(htf, fastP, slowP);
  if (!htfBias) return null;

  const closes = entry.map((c) => c.close);
  const eFast = ema(closes, fastP);
  const eSlow = ema(closes, slowP);
  if (eFast.length < 2 || eSlow.length < 2) return null;
  const fNow = eFast[eFast.length - 1]!;
  const sNow = eSlow[eSlow.length - 1]!;
  const last = entry[entry.length - 1]!;

  if (htfBias === "LONG" && fNow > sNow) {
    if (last.low <= fNow + touchAtr * atrVal && last.close > fNow && last.close > last.open) {
      const sl = Math.min(...entry.slice(-swingBars).map((b) => b.low)) - buf;
      return buildCandidate(spec, "LONG", last.close, sl, atrVal, ["HTF & LTF EMA21>EMA55", "Pullback to EMA21 & bullish reclaim", "Structure swing low stop"], { emaFast: fNow });
    }
  } else if (htfBias === "SHORT" && fNow < sNow) {
    if (last.high >= fNow - touchAtr * atrVal && last.close < fNow && last.close < last.open) {
      const sl = Math.max(...entry.slice(-swingBars).map((b) => b.high)) + buf;
      return buildCandidate(spec, "SHORT", last.close, sl, atrVal, ["HTF & LTF EMA21<EMA55", "Pullback to EMA21 & bearish reclaim", "Structure swing high stop"], { emaFast: fNow });
    }
  }
  return null;
}

function evalEmpDay1(spec: CryptoKbStrategySpec, entry: Candle[], atrVal: number): SignalCandidate | null {
  if (entry.length < 50) return null;
  const last = entry[entry.length - 1]!;
  const lastDay = utcDateKey(last.closeTime);
  const priorDayBars = entry.filter((b) => utcDateKey(b.closeTime) < lastDay);
  if (priorDayBars.length === 0) return null;
  const prevDay = utcDateKey(priorDayBars[priorDayBars.length - 1]!.closeTime);
  const dayBars = priorDayBars.filter((b) => utcDateKey(b.closeTime) === prevDay);
  if (dayBars.length === 0) return null;

  const hp = Math.max(...dayBars.map((b) => b.high));
  const lp = Math.min(...dayBars.map((b) => b.low));
  const cp = dayBars[dayBars.length - 1]!.close;
  const p = (hp + lp + cp) / 3;
  const r = hp - lp;
  const pivots = [p, p + 0.382 * r, p + 0.618 * r, p + r, p - 0.382 * r, p - 0.618 * r, p - r];

  const todayBars = entry.filter((b) => utcDateKey(b.closeTime) === lastDay);
  if (todayBars.length === 0) return null;
  let pvSum = 0;
  let vSum = 0;
  for (const b of todayBars) {
    const vol = Math.max(b.volume ?? 1, 1);
    pvSum += ((b.high + b.low + b.close) / 3) * vol;
    vSum += vol;
  }
  const vwap = vSum > 0 ? pvSum / vSum : last.close;

  const rsiArr = computeWilderRsi(entry.slice(-45).map((b) => b.close), Number(spec.params.rsiPeriod ?? 14));
  const stochP = Number(spec.params.stochPeriod ?? 14);
  if (rsiArr.length < stochP + 4) return null;
  const stochs: number[] = [];
  for (let i = stochP; i <= rsiArr.length; i++) {
    const win = rsiArr.slice(i - stochP, i);
    const lo = Math.min(...win);
    const hi = Math.max(...win);
    stochs.push(hi > lo ? ((rsiArr[i - 1]! - lo) / (hi - lo)) * 100 : 50);
  }
  if (stochs.length < 4) return null;
  const kNow = (stochs[stochs.length - 1]! + stochs[stochs.length - 2]! + stochs[stochs.length - 3]!) / 3;
  const kPrev = (stochs[stochs.length - 2]! + stochs[stochs.length - 3]! + stochs[stochs.length - 4]!) / 3;
  const dNow = (kNow + kPrev) / 2;
  const dPrev = kPrev;

  const pivotTol = Number(spec.params.pivotTouchAtr ?? 0.35) * atrVal;
  const nearPivot = pivots.some((lvl) => Math.abs(last.close - lvl) <= pivotTol || (last.low <= lvl && lvl <= last.high));
  if (!nearPivot) return null;

  const swingBars = Number(spec.params.swingLookbackBars ?? 5);
  const buf = spec.stopLossParams.atrMultiplier * atrVal;
  if (kPrev <= dPrev && kNow > dNow && last.close > vwap) {
    const sl = Math.min(...entry.slice(-swingBars).map((b) => b.low)) - buf;
    return buildCandidate(spec, "LONG", last.close, sl, atrVal, ["Prior UTC day Fib pivot confluence", "Close above UTC session VWAP", "Stoch RSI bullish K/D cross (no OB/OS gate)"], { vwap: round8(vwap) });
  }
  if (kPrev >= dPrev && kNow < dNow && last.close < vwap) {
    const sl = Math.max(...entry.slice(-swingBars).map((b) => b.high)) + buf;
    return buildCandidate(spec, "SHORT", last.close, sl, atrVal, ["Prior UTC day Fib pivot confluence", "Close below UTC session VWAP", "Stoch RSI bearish K/D cross (no OB/OS gate)"], { vwap: round8(vwap) });
  }
  return null;
}

export function evaluateCryptoKbStrategy(
  strategyId: string,
  entryCandlesRaw: Candle[],
  htfCandlesRaw: Candle[] = []
): SignalCandidate | null {
  const spec = getCryptoKbSpec(strategyId);
  const entry = onlyClosedCandles(entryCandlesRaw);
  if (entry.length === 0) return null;
  const lastCloseTime = entry[entry.length - 1]!.closeTime;
  const htf = onlyClosedCandles(htfCandlesRaw).filter((c) => c.closeTime <= lastCloseTime);
  const atrVal = computeWilderAtr(entry, spec.stopLossParams.atrPeriod);
  if (atrVal <= 0) return null;

  switch (spec.strategyId) {
    case "KB-MS-BOS-RETEST-1H":
    case "KB-MS-BOS-RETEST-4H":
      return evalMsBosRetest(spec, entry, htf, atrVal);
    case "KB-SWEEP-BMS-15M":
    case "KB-SWEEP-BMS-1H-ATR":
      return evalSweepBms(spec, entry, htf, atrVal);
    case "KB-OB-RTO-DIRECT-1H":
      return evalObRtoDirect(spec, entry, htf, atrVal);
    case "KB-OB-FVG-CHOCH-1H":
      return evalObFvgChoch(spec, entry, htf, atrVal);
    case "KB-CTB-SR-PIN-1H":
      return evalCtbSrPinOrEngulf(spec, entry, htf, atrVal, "PIN");
    case "KB-CTB-SR-ENGULF-15M":
      return evalCtbSrPinOrEngulf(spec, entry, htf, atrVal, "ENGULF");
    case "KB-RAYNER-STAGE-REV-1H":
    case "KB-RAYNER-STAGE-REV-4H":
      return evalRaynerStageRev(spec, entry, htf, atrVal);
    case "KB-EMP-EMA-PULLBACK-1H":
      return evalEmpEmaPullback(spec, entry, htf, atrVal);
    case "KB-EMP-DAY1-15M":
      return evalEmpDay1(spec, entry, atrVal);
    default:
      throw new Error(`Unhandled strategyId: ${spec.strategyId}`);
  }
}
