import type { DonchianBarInput } from "./donchian-swing.js";
import { resolveAuthoritativeQualificationStatus } from "./strategy-selection-engine.js";

export type StrategyOriginType =
  | "ORIGINAL_SIGNAL_ENGINE"
  | "FAITHFUL_EXTERNAL_REIMPLEMENTATION"
  | "MODIFIED_ADAPTATION";

export type StrategyCatalogueMetadata = {
  strategyId: string;
  version: string;
  timeframe: "15m" | "1h" | "4h" | "1d";
  originType: StrategyOriginType;
  hypothesis: string;
  sourceRepo: string | null;
  sourceFile: string | null;
  license: string;
  suitableRegimes: readonly string[];
  minBarsRequired: number;
};

export type StrategyCandidateSignal = {
  strategyId: string;
  strategyVersion: string;
  symbol: string;
  timeframe: "15m" | "1h" | "4h" | "1d";
  direction: "LONG" | "SHORT";
  signalTime: number;
  entryPrice: number;
  stopLoss: number;
  takeProfit: number;
  riskRewardRatio: number;
  rationale: readonly string[];
};

export const STRATEGY_CATALOGUE_META: readonly StrategyCatalogueMetadata[] = [
  {
    strategyId: "ORIG-SWING-1D-TSMOM-VOL-TARGET-V1",
    version: "1.0.0",
    timeframe: "1d",
    originType: "ORIGINAL_SIGNAL_ENGINE",
    hypothesis: "Time-series momentum persistence (30d/90d) with volatility-bounded ATR sizing",
    sourceRepo: null,
    sourceFile: "packages/core/src/strategy-intelligence-catalogue.ts",
    license: "Signal-Engine-Internal",
    suitableRegimes: ["TREND_UP", "TREND_DOWN"],
    minBarsRequired: 95
  },
  {
    strategyId: "ORIG-INTRA-4H-COMPRESSION-BREAK-V1",
    version: "1.0.0",
    timeframe: "4h",
    originType: "ORIGINAL_SIGNAL_ENGINE",
    hypothesis: "ATR compression followed by volume-confirmed range expansion aligned with 1d trend",
    sourceRepo: null,
    sourceFile: "packages/core/src/strategy-intelligence-catalogue.ts",
    license: "Signal-Engine-Internal",
    suitableRegimes: ["TREND_UP", "TREND_DOWN", "HIGH_VOL"],
    minBarsRequired: 60
  },
  {
    strategyId: "OSS-SWING-4H-BB-KC-SQUEEZE-V1",
    version: "1.0.0",
    timeframe: "4h",
    originType: "FAITHFUL_EXTERNAL_REIMPLEMENTATION",
    hypothesis: "Bollinger Band inside Keltner Channel squeeze release with RSI & volume filter",
    sourceRepo: "https://github.com/jicheolha/crypto-trading-bot",
    sourceFile: "src/strategy/keltrader_squeeze (Bollinger + Keltner Squeeze)",
    license: "MIT",
    suitableRegimes: ["TREND_UP", "TREND_DOWN", "HIGH_VOL"],
    minBarsRequired: 40
  },
  {
    strategyId: "OSS-SWING-4H-SUPERTREND-ATR-V1",
    version: "1.0.0",
    timeframe: "4h",
    originType: "FAITHFUL_EXTERNAL_REIMPLEMENTATION",
    hypothesis: "Causal ATR(10, mult=3.0) Supertrend regime-flip trend following",
    sourceRepo: "https://github.com/hackingthemarkets/supertrend-crypto-bot",
    sourceFile: "supertrend.py",
    license: "MIT-Educational",
    suitableRegimes: ["TREND_UP", "TREND_DOWN"],
    minBarsRequired: 30
  },
  {
    strategyId: "OSS-SWING-1D-ICHIMOKU-CLOUD-V1",
    version: "1.0.0",
    timeframe: "1d",
    originType: "FAITHFUL_EXTERNAL_REIMPLEMENTATION",
    hypothesis: "Causal Ichimoku Tenkan/Kijun & displaced Kumo cloud breakout (no Chikou look-ahead)",
    sourceRepo: "https://github.com/fearless-spider/IKH-Quant-Connect",
    sourceFile: "main.py (Ichimoku Kinko Hyo)",
    license: "MIT",
    suitableRegimes: ["TREND_UP", "TREND_DOWN"],
    minBarsRequired: 85
  }
];

function sma(vals: readonly number[], period: number, idx: number): number | null {
  if (idx + 1 < period) return null;
  let sum = 0;
  for (let i = idx - period + 1; i <= idx; i++) sum += vals[i]!;
  return sum / period;
}

function stddev(vals: readonly number[], period: number, idx: number, meanVal: number): number | null {
  if (idx + 1 < period) return null;
  let sumSq = 0;
  for (let i = idx - period + 1; i <= idx; i++) {
    const d = vals[i]! - meanVal;
    sumSq += d * d;
  }
  return Math.sqrt(sumSq / period);
}

function atrAt(bars: readonly DonchianBarInput[], period: number, idx: number): number | null {
  if (idx < period) return null;
  let sum = 0;
  for (let i = idx - period + 1; i <= idx; i++) {
    const b = bars[i]!;
    const prevClose = bars[i - 1]!.close;
    const tr = Math.max(b.high - b.low, Math.abs(b.high - prevClose), Math.abs(b.low - prevClose));
    sum += tr;
  }
  return sum / period;
}

function rsiAt(closes: readonly number[], period: number, idx: number): number | null {
  if (idx < period) return null;
  let gains = 0;
  let losses = 0;
  for (let i = idx - period + 1; i <= idx; i++) {
    const diff = closes[i]! - closes[i - 1]!;
    if (diff > 0) gains += diff;
    else losses -= diff;
  }
  if (losses === 0) return 100;
  const rs = gains / losses;
  return 100 - 100 / (1 + rs);
}

/**
 * Evaluates a single bar index causally (using only bars[0..idx]) for any of the 5 strategies.
 * Entry is at bars[idx + 1].open (handled by the backtester) or proposed at bars[idx].close for live advisory.
 */
export function evaluateCatalogueStrategyAtBar(
  strategyId: string,
  symbol: string,
  bars: readonly DonchianBarInput[],
  idx: number,
  htfTrendDir?: "LONG" | "SHORT" | "NEUTRAL",
  mode: "RESEARCH_BACKTEST" | "LIVE_SELECTION" = "RESEARCH_BACKTEST"
): StrategyCandidateSignal | null {
  if (
    mode === "LIVE_SELECTION" &&
    resolveAuthoritativeQualificationStatus(strategyId, "INSUFFICIENT_EVIDENCE") !== "QUALIFIED"
  ) {
    return null;
  }
  if (idx < 30 || idx >= bars.length) return null;
  const bar = bars[idx]!;
  if (bar.complete === false || bar.close <= 0 || bar.high < bar.low) return null;
  const closes = bars.map((b) => b.close);
  const vols = bars.map((b) => b.volume ?? 0);
  const atr14 = atrAt(bars, 14, idx);
  if (atr14 === null || atr14 <= 0) return null;

  if (strategyId === "ORIG-SWING-1D-TSMOM-VOL-TARGET-V1") {
    if (idx < 90) return null;
    const ret30 = bar.close / bars[idx - 30]!.close - 1;
    const ret90 = bar.close / bars[idx - 90]!.close - 1;
    const volPct = atr14 / bar.close;
    if (volPct < 0.015 || volPct > 0.12) return null;

    let direction: "LONG" | "SHORT" | null = null;
    if (ret30 > 0.03 && ret90 > 0.05) direction = "LONG";
    else if (ret30 < -0.03 && ret90 < -0.05) direction = "SHORT";
    if (!direction) return null;

    const risk = Math.max(bar.close * 0.025, atr14 * 2.0);
    const stopLoss = direction === "LONG" ? bar.close - risk : bar.close + risk;
    const takeProfit = direction === "LONG" ? bar.close + risk * 3.0 : bar.close - risk * 3.0;
    return {
      strategyId,
      strategyVersion: "1.0.0",
      symbol,
      timeframe: "1d",
      direction,
      signalTime: bar.openTime,
      entryPrice: bar.close,
      stopLoss,
      takeProfit,
      riskRewardRatio: 3.0,
      rationale: [`30d ret ${(ret30 * 100).toFixed(1)}%`, `90d ret ${(ret90 * 100).toFixed(1)}%`, `ATR/Price ${(volPct * 100).toFixed(2)}%`]
    };
  }

  if (strategyId === "ORIG-INTRA-4H-COMPRESSION-BREAK-V1") {
    if (idx < 55) return null;
    const atr50 = atrAt(bars, 50, idx);
    const volSma = sma(vols, 20, idx);
    if (atr50 === null || atr50 <= 0 || volSma === null || volSma <= 0) return null;
    const compRatio = atr14 / atr50;
    if (compRatio >= 0.82 || (bar.volume ?? 0) < volSma * 1.25) return null;

    let hi12 = -Infinity;
    let lo12 = Infinity;
    for (let j = idx - 12; j < idx; j++) {
      if (bars[j]!.high > hi12) hi12 = bars[j]!.high;
      if (bars[j]!.low < lo12) lo12 = bars[j]!.low;
    }

    let direction: "LONG" | "SHORT" | null = null;
    if (bar.close > hi12 && htfTrendDir !== "SHORT") direction = "LONG";
    else if (bar.close < lo12 && htfTrendDir !== "LONG") direction = "SHORT";
    if (!direction) return null;

    const risk = Math.max(bar.close * 0.012, atr14 * 1.8);
    const stopLoss = direction === "LONG" ? bar.close - risk : bar.close + risk;
    const takeProfit = direction === "LONG" ? bar.close + risk * 2.5 : bar.close - risk * 2.5;
    return {
      strategyId,
      strategyVersion: "1.0.0",
      symbol,
      timeframe: "4h",
      direction,
      signalTime: bar.openTime,
      entryPrice: bar.close,
      stopLoss,
      takeProfit,
      riskRewardRatio: 2.5,
      rationale: [`ATR14/ATR50=${compRatio.toFixed(2)}`, `Volume ${(vols[idx]! / volSma).toFixed(2)}x SMA20`, `HTF=${htfTrendDir ?? "NEUTRAL"}`]
    };
  }

  if (strategyId === "OSS-SWING-4H-BB-KC-SQUEEZE-V1") {
    if (idx < 25) return null;
    const basis = sma(closes, 20, idx);
    const prevBasis = sma(closes, 20, idx - 1);
    const atr20 = atrAt(bars, 20, idx);
    const prevAtr20 = atrAt(bars, 20, idx - 1);
    const rsi = rsiAt(closes, 14, idx);
    const volSma = sma(vols, 20, idx);
    if (basis === null || prevBasis === null || atr20 === null || prevAtr20 === null || rsi === null || volSma === null) return null;

    const sd = stddev(closes, 20, idx, basis)!;
    const prevSd = stddev(closes, 20, idx - 1, prevBasis)!;
    const bbUp = basis + 2.0 * sd;
    const bbLo = basis - 2.0 * sd;
    const kcUp = basis + 1.5 * atr20;
    const kcLo = basis - 1.5 * atr20;

    const prevSqueezeOn = prevBasis + 2.0 * prevSd < prevBasis + 1.5 * prevAtr20 && prevBasis - 2.0 * prevSd > prevBasis - 1.5 * prevAtr20;
    const curSqueezeOff = bbUp > kcUp || bbLo < kcLo;
    if (!prevSqueezeOn || !curSqueezeOff || (vols[idx] ?? 0) < volSma) return null;

    let direction: "LONG" | "SHORT" | null = null;
    if (bar.close > bbUp && rsi > 45 && rsi < 70) direction = "LONG";
    else if (bar.close < bbLo && rsi < 55 && rsi > 30) direction = "SHORT";
    if (!direction) return null;

    const risk = Math.max(bar.close * 0.012, atr14 * 2.0);
    const stopLoss = direction === "LONG" ? bar.close - risk : bar.close + risk;
    const takeProfit = direction === "LONG" ? bar.close + risk * 2.5 : bar.close - risk * 2.5;
    return {
      strategyId,
      strategyVersion: "1.0.0",
      symbol,
      timeframe: "4h",
      direction,
      signalTime: bar.openTime,
      entryPrice: bar.close,
      stopLoss,
      takeProfit,
      riskRewardRatio: 2.5,
      rationale: [`BB/KC squeeze release`, `RSI(14)=${rsi.toFixed(1)}`, `MIT: jicheolha/crypto-trading-bot`]
    };
  }

  if (strategyId === "OSS-SWING-4H-SUPERTREND-ATR-V1") {
    if (idx < 25) return null;
    // Faithful trailed Supertrend(ATR10, mult=3.0) over causal window [11..idx]
    let finalUp = 0;
    let finalDn = 0;
    let inUptrend = true;
    let prevInUptrend = true;
    for (let k = 11; k <= idx; k++) {
      const a = atrAt(bars, 10, k);
      if (a === null) return null;
      const mid = (bars[k]!.high + bars[k]!.low) / 2;
      const basicUp = mid + 3.0 * a;
      const basicDn = mid - 3.0 * a;
      if (k === 11) {
        finalUp = basicUp;
        finalDn = basicDn;
        inUptrend = bars[k]!.close >= finalUp;
        prevInUptrend = inUptrend;
        continue;
      }
      const prevClose = bars[k - 1]!.close;
      finalUp = basicUp < finalUp || prevClose > finalUp ? basicUp : finalUp;
      finalDn = basicDn > finalDn || prevClose < finalDn ? basicDn : finalDn;
      prevInUptrend = inUptrend;
      if (inUptrend && bars[k]!.close < finalDn) inUptrend = false;
      else if (!inUptrend && bars[k]!.close > finalUp) inUptrend = true;
    }

    let direction: "LONG" | "SHORT" | null = null;
    if (!prevInUptrend && inUptrend) direction = "LONG";
    else if (prevInUptrend && !inUptrend) direction = "SHORT";
    if (!direction) return null;

    const risk = Math.max(bar.close * 0.015, atr14 * 2.5);
    const stopLoss = direction === "LONG" ? bar.close - risk : bar.close + risk;
    const takeProfit = direction === "LONG" ? bar.close + risk * 2.5 : bar.close - risk * 2.5;
    return {
      strategyId,
      strategyVersion: "1.0.0",
      symbol,
      timeframe: "4h",
      direction,
      signalTime: bar.openTime,
      entryPrice: bar.close,
      stopLoss,
      takeProfit,
      riskRewardRatio: 2.5,
      rationale: [`Supertrend(10, 3.0) flip`, `hackingthemarkets/supertrend-crypto-bot`]
    };
  }

  if (strategyId === "OSS-SWING-1D-ICHIMOKU-CLOUD-V1") {
    if (idx < 80) return null;
    const donchMid = (endIdx: number, p: number) => {
      let hi = -Infinity;
      let lo = Infinity;
      for (let j = endIdx - p + 1; j <= endIdx; j++) {
        if (bars[j]!.high > hi) hi = bars[j]!.high;
        if (bars[j]!.low < lo) lo = bars[j]!.low;
      }
      return (hi + lo) / 2;
    };
    const tenkan = donchMid(idx, 9);
    const kijun = donchMid(idx, 26);
    // Strictly causal Kumo: Span A & B computed 26 bars ago and projected forward to idx
    const senkouA = (donchMid(idx - 26, 9) + donchMid(idx - 26, 26)) / 2;
    const senkouB = donchMid(idx - 26, 52);
    const kumoTop = Math.max(senkouA, senkouB);
    const kumoBot = Math.min(senkouA, senkouB);
    const prevClose = bars[idx - 1]!.close;

    let direction: "LONG" | "SHORT" | null = null;
    if (tenkan > kijun && prevClose <= kumoTop && bar.close > kumoTop) direction = "LONG";
    else if (tenkan < kijun && prevClose >= kumoBot && bar.close < kumoBot) direction = "SHORT";
    if (!direction) return null;

    const risk = Math.max(bar.close * 0.025, atr14 * 2.0);
    const stopLoss = direction === "LONG" ? bar.close - risk : bar.close + risk;
    const takeProfit = direction === "LONG" ? bar.close + risk * 3.0 : bar.close - risk * 3.0;
    return {
      strategyId,
      strategyVersion: "1.0.0",
      symbol,
      timeframe: "1d",
      direction,
      signalTime: bar.openTime,
      entryPrice: bar.close,
      stopLoss,
      takeProfit,
      riskRewardRatio: 3.0,
      rationale: [`Tenkan(${tenkan.toFixed(2)}) vs Kijun(${kijun.toFixed(2)})`, `Causal Kumo breakout`, `MIT: fearless-spider/IKH-Quant-Connect`]
    };
  }

  return null;
}
