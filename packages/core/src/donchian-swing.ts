import type { Direction } from "./index.js";

export const DONCHIAN_SWING_STRATEGY_ID = "NX-SWING-1D-DONCHIAN-TREND-V1" as const;
export const DONCHIAN_SWING_VERSION = "1.0.0" as const;
export const DONCHIAN_SWING_CONFIG_HASH = "6c454019d7daddf2" as const;
export const DONCHIAN_SWING_TIMEFRAME = "1d" as const;

export const DONCHIAN_SWING_PARAMS = {
  emaFastPeriod: 20,
  emaSlowPeriod: 50,
  atrPeriod: 14,
  adxPeriod: 14,
  adxMin: 18,
  donchianPeriod: 20,
  atrStopMultiple: 2.0,
  minStopDistancePct: 0.03,
  maxStopDistancePct: 0.25,
  rrTarget: 3.0,
  maxHoldBars: 45,
  warmupBars: 60,
  minBarsRequired: 100,
  maxOpenPositions: 5,
  maxSameDirectionPositions: 2,
  baseRiskPerTradePct: 0.01,
  primaryCostBps: 20,
  stressCostBps: 30,
  fundingBpsPer8h: 1.0
} as const;

export type DonchianBarInput = {
  openTime: number;
  closeTime?: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume?: number;
  complete?: boolean;
};

export type DonchianSanitizedBar = {
  openTime: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
};

export type DonchianSplit = "TRAIN" | "VAL" | "OOS";
export type DonchianExitReason = "TP" | "SL" | "TIME" | "AMBIGUOUS_SL";
export type DonchianRejectionReason =
  | "INCOMPLETE_CANDLE"
  | "INVALID_OHLC"
  | "DUPLICATE_CANDLE"
  | "INSUFFICIENT_CANDLES"
  | "STOP_OUT_OF_BOUNDS"
  | "NO_NEXT_BAR"
  | "PORTFOLIO_MAX_OPEN"
  | "PORTFOLIO_MAX_SAME_DIR";

export type DonchianRejectedEvent = {
  symbol: string;
  openTime: number;
  reason: DonchianRejectionReason;
  detail?: string;
};

export type DonchianTrade = {
  strategyId: typeof DONCHIAN_SWING_STRATEGY_ID;
  strategyVersion: typeof DONCHIAN_SWING_VERSION;
  configHash: typeof DONCHIAN_SWING_CONFIG_HASH;
  symbol: string;
  timeframe: typeof DONCHIAN_SWING_TIMEFRAME;
  direction: Direction;
  signalTime: number;
  entryTime: number;
  exitTime: number;
  entryPrice: number;
  stopLoss: number;
  takeProfit: number;
  exitPrice: number;
  stopDistancePct: number;
  positionNotionalPct: number;
  riskPct: number;
  holdBars: number;
  grossR: number;
  costR20bps: number;
  netR20bps: number;
  costR30bps: number;
  netR30bps: number;
  exitReason: DonchianExitReason;
  split: DonchianSplit;
  donchianHigh: number;
  donchianLow: number;
  emaFast: number;
  emaSlow: number;
  atr: number;
  adx: number;
};

export type DonchianSymbolEvalResult = {
  symbol: string;
  acceptedBars: DonchianSanitizedBar[];
  trades: DonchianTrade[];
  rejections: DonchianRejectedEvent[];
  indicators: {
    ema20: number[];
    ema50: number[];
    atr14: number[];
    adx14: number[];
  };
};

export type DonchianPortfolioResult = {
  rawTrades: DonchianTrade[];
  cappedTrades: DonchianTrade[];
  rejections: DonchianRejectedEvent[];
  summary: {
    rawCount: number;
    cappedCount: number;
    trainCount: number;
    valCount: number;
    oosCount: number;
    clusters: number;
    effectiveSampleSize: number;
    grossExpectancyR: number;
    netExpectancy20bpsR: number;
    netExpectancy30bpsR: number;
    grossPf: number;
    netPf20bps: number;
    netPf30bps: number;
    oosNetExpectancy20bpsR: number;
    oosNetPf20bps: number;
    maxDrawdown20bpsPct: number;
  };
};

/**
 * Sanitize raw daily candles deterministically:
 * - Reject incomplete candles (complete === false)
 * - Reject non-finite / non-positive / invalid OHLC bounds or negative volume
 * - Sort ascending by openTime and reject duplicate openTime bars
 */
export function sanitizeDonchianCandles(
  symbol: string,
  rawBars: readonly DonchianBarInput[]
): { bars: DonchianSanitizedBar[]; rejections: DonchianRejectedEvent[] } {
  const rejections: DonchianRejectedEvent[] = [];
  const valid: DonchianSanitizedBar[] = [];

  for (const b of rawBars) {
    if (b.complete === false) {
      rejections.push({ symbol, openTime: b.openTime, reason: "INCOMPLETE_CANDLE" });
      continue;
    }
    const vals = [b.open, b.high, b.low, b.close];
    const vol = b.volume ?? 0;
    if (
      !Number.isFinite(b.openTime) ||
      !vals.every(Number.isFinite) ||
      vals.some((v) => v <= 0) ||
      !Number.isFinite(vol) ||
      vol < 0 ||
      b.high < Math.max(b.open, b.close, b.low) ||
      b.low > Math.min(b.open, b.close, b.high)
    ) {
      rejections.push({ symbol, openTime: b.openTime, reason: "INVALID_OHLC" });
      continue;
    }
    valid.push({
      openTime: b.openTime,
      open: b.open,
      high: b.high,
      low: b.low,
      close: b.close,
      volume: vol
    });
  }

  valid.sort((a, b) => a.openTime - b.openTime);
  const deduped: DonchianSanitizedBar[] = [];
  for (const b of valid) {
    if (deduped.length > 0 && deduped[deduped.length - 1]!.openTime === b.openTime) {
      rejections.push({ symbol, openTime: b.openTime, reason: "DUPLICATE_CANDLE" });
      continue;
    }
    deduped.push(b);
  }
  return { bars: deduped, rejections };
}

/** Seeded at vals[0] matching the Python reference ema_series(). */
export function donchianEmaSeries(vals: readonly number[], period: number): number[] {
  if (vals.length === 0) return [];
  const k = 2.0 / (period + 1);
  const out: number[] = [vals[0]!];
  for (let i = 1; i < vals.length; i++) {
    out.push(vals[i]! * k + out[i - 1]! * (1.0 - k));
  }
  return out;
}

/** Wilder RMA ATR(14) matching the Python reference atr_series(). */
export function donchianAtrSeries(bars: readonly DonchianSanitizedBar[], period = 14): number[] {
  if (bars.length === 0) return [];
  const trs: number[] = [bars[0]!.high - bars[0]!.low];
  for (let i = 1; i < bars.length; i++) {
    const b = bars[i]!;
    const p = bars[i - 1]!;
    trs.push(Math.max(b.high - b.low, Math.abs(b.high - p.close), Math.abs(b.low - p.close)));
  }
  const out: number[] = [trs[0]!];
  const alpha = 1.0 / period;
  for (let i = 1; i < trs.length; i++) {
    out.push(out[i - 1]! * (1.0 - alpha) + trs[i]! * alpha);
  }
  return out;
}

/** Wilder ADX(14) matching the Python reference adx_series(). */
export function donchianAdxSeries(bars: readonly DonchianSanitizedBar[], period = 14): number[] {
  const n = bars.length;
  if (n < 2) return new Array<number>(n).fill(0.0);
  const plusDm = new Array<number>(n).fill(0.0);
  const minusDm = new Array<number>(n).fill(0.0);
  const tr = new Array<number>(n).fill(bars[0]!.high - bars[0]!.low);

  for (let i = 1; i < n; i++) {
    const up = bars[i]!.high - bars[i - 1]!.high;
    const dn = bars[i - 1]!.low - bars[i]!.low;
    plusDm[i] = up > dn && up > 0 ? up : 0.0;
    minusDm[i] = dn > up && dn > 0 ? dn : 0.0;
    tr[i] = Math.max(
      bars[i]!.high - bars[i]!.low,
      Math.abs(bars[i]!.high - bars[i - 1]!.close),
      Math.abs(bars[i]!.low - bars[i - 1]!.close)
    );
  }

  const alpha = 1.0 / period;
  let smTr = tr[0]!;
  let smP = 0.0;
  let smM = 0.0;
  const dxList = new Array<number>(n).fill(0.0);
  for (let i = 1; i < n; i++) {
    smTr = smTr * (1.0 - alpha) + tr[i]! * alpha;
    smP = smP * (1.0 - alpha) + plusDm[i]! * alpha;
    smM = smM * (1.0 - alpha) + minusDm[i]! * alpha;
    if (smTr > 0) {
      const pdi = (100.0 * smP) / smTr;
      const mdi = (100.0 * smM) / smTr;
      const denom = pdi + mdi;
      dxList[i] = denom > 0 ? (100.0 * Math.abs(pdi - mdi)) / denom : 0.0;
    }
  }

  const adx = new Array<number>(n).fill(0.0);
  for (let i = 1; i < n; i++) {
    adx[i] = adx[i - 1]! * (1.0 - alpha) + dxList[i]! * alpha;
  }
  return adx;
}

export function computeDonchianCostR(stopDistancePct: number, holdBars: number, costBps: number, fundingBpsPer8h = 1.0): number {
  const periodHours = 24.0;
  const holdHours = Math.max(periodHours, holdBars * periodHours);
  const fundingBps = fundingBpsPer8h * (holdHours / 8.0);
  const totalCostPct = (costBps + fundingBps) / 10_000.0;
  return totalCostPct / Math.max(stopDistancePct, 1e-6);
}

/**
 * Evaluate NX-SWING-1D-DONCHIAN-TREND-V1 deterministically on one symbol's daily bars.
 * Zero lookahead: signal evaluated at closed bar i, entry at bar i+1 open.
 */
export function evaluateDonchianSymbol(
  symbol: string,
  rawBars: readonly DonchianBarInput[],
  slMult = 1.0
): DonchianSymbolEvalResult {
  const { bars, rejections } = sanitizeDonchianCandles(symbol, rawBars);
  const n = bars.length;
  if (n < DONCHIAN_SWING_PARAMS.minBarsRequired) {
    rejections.push({
      symbol,
      openTime: n > 0 ? bars[n - 1]!.openTime : 0,
      reason: "INSUFFICIENT_CANDLES",
      detail: `bars=${n} < ${DONCHIAN_SWING_PARAMS.minBarsRequired}`
    });
    return { symbol, acceptedBars: bars, trades: [], rejections, indicators: { ema20: [], ema50: [], atr14: [], adx14: [] } };
  }

  const closes = bars.map((b) => b.close);
  const ema20 = donchianEmaSeries(closes, DONCHIAN_SWING_PARAMS.emaFastPeriod);
  const ema50 = donchianEmaSeries(closes, DONCHIAN_SWING_PARAMS.emaSlowPeriod);
  const atr14 = donchianAtrSeries(bars, DONCHIAN_SWING_PARAMS.atrPeriod);
  const adx14 = donchianAdxSeries(bars, DONCHIAN_SWING_PARAMS.adxPeriod);

  const trainEnd = Math.floor(n * 0.5);
  const valEnd = Math.floor(n * 0.75);
  const splitFor = (idx: number): DonchianSplit => (idx < trainEnd ? "TRAIN" : idx < valEnd ? "VAL" : "OOS");

  const trades: DonchianTrade[] = [];
  let cooldownUntil: number = DONCHIAN_SWING_PARAMS.warmupBars;

  for (let i = DONCHIAN_SWING_PARAMS.warmupBars; i < n - 2; i++) {
    if (i <= cooldownUntil) continue;
    const b = bars[i]!;
    const a = atr14[i]!;
    if (a <= 0 || adx14[i]! < DONCHIAN_SWING_PARAMS.adxMin) continue;

    let donHi = -Infinity;
    let donLo = Infinity;
    for (let k = i - DONCHIAN_SWING_PARAMS.donchianPeriod; k < i; k++) {
      if (bars[k]!.high > donHi) donHi = bars[k]!.high;
      if (bars[k]!.low < donLo) donLo = bars[k]!.low;
    }

    let direction: Direction | null = null;
    let slPrice = 0;
    if (ema20[i]! > ema50[i]! && b.close > donHi) {
      direction = "LONG";
      slPrice = b.close - DONCHIAN_SWING_PARAMS.atrStopMultiple * a * slMult;
    } else if (ema20[i]! < ema50[i]! && b.close < donLo) {
      direction = "SHORT";
      slPrice = b.close + DONCHIAN_SWING_PARAMS.atrStopMultiple * a * slMult;
    }
    if (direction === null) continue;

    const entryIdx = i + 1;
    if (entryIdx >= n) {
      rejections.push({ symbol, openTime: b.openTime, reason: "NO_NEXT_BAR" });
      continue;
    }
    const entryPrice = bars[entryIdx]!.open;
    if (entryPrice <= 0) continue;

    const floorDist = entryPrice * DONCHIAN_SWING_PARAMS.minStopDistancePct;
    const rawDist = direction === "LONG" ? entryPrice - slPrice : slPrice - entryPrice;
    const dist = Math.max(rawDist, floorDist);
    const sl = direction === "LONG" ? entryPrice - dist : entryPrice + dist;
    const tp = direction === "LONG" ? entryPrice + dist * DONCHIAN_SWING_PARAMS.rrTarget : entryPrice - dist * DONCHIAN_SWING_PARAMS.rrTarget;
    const stopPct = dist / entryPrice;

    if (stopPct <= 0 || stopPct > DONCHIAN_SWING_PARAMS.maxStopDistancePct) {
      rejections.push({ symbol, openTime: b.openTime, reason: "STOP_OUT_OF_BOUNDS", detail: `stopPct=${stopPct}` });
      cooldownUntil = entryIdx;
      continue;
    }

    const lastIdx = Math.min(n - 1, entryIdx + DONCHIAN_SWING_PARAMS.maxHoldBars - 1);
    let exitIdx = lastIdx;
    let exitReason: DonchianExitReason = "TIME";
    let grossR = 0;
    let exitPrice = bars[lastIdx]!.close;

    let resolved = false;
    for (let k = entryIdx; k <= lastIdx; k++) {
      const bk = bars[k]!;
      const hitSl = direction === "LONG" ? bk.low <= sl : bk.high >= sl;
      const hitTp = direction === "LONG" ? bk.high >= tp : bk.low <= tp;

      if (hitSl && hitTp) {
        exitIdx = k;
        exitReason = "AMBIGUOUS_SL";
        grossR = -1.0;
        exitPrice = sl;
        resolved = true;
        break;
      }
      if (hitSl) {
        exitIdx = k;
        exitReason = "SL";
        grossR = -1.0;
        exitPrice = sl;
        resolved = true;
        break;
      }
      if (hitTp) {
        exitIdx = k;
        exitReason = "TP";
        grossR = DONCHIAN_SWING_PARAMS.rrTarget;
        exitPrice = tp;
        resolved = true;
        break;
      }
    }

    if (!resolved) {
      const pnl = direction === "LONG" ? exitPrice - entryPrice : entryPrice - exitPrice;
      grossR = pnl / dist;
    }

    const holdBars = exitIdx - entryIdx + 1;
    const costR20 = computeDonchianCostR(stopPct, holdBars, DONCHIAN_SWING_PARAMS.primaryCostBps, DONCHIAN_SWING_PARAMS.fundingBpsPer8h);
    const costR30 = computeDonchianCostR(stopPct, holdBars, DONCHIAN_SWING_PARAMS.stressCostBps, DONCHIAN_SWING_PARAMS.fundingBpsPer8h);

    trades.push({
      strategyId: DONCHIAN_SWING_STRATEGY_ID,
      strategyVersion: DONCHIAN_SWING_VERSION,
      configHash: DONCHIAN_SWING_CONFIG_HASH,
      symbol,
      timeframe: DONCHIAN_SWING_TIMEFRAME,
      direction,
      signalTime: b.openTime,
      entryTime: bars[entryIdx]!.openTime,
      exitTime: bars[exitIdx]!.openTime,
      entryPrice,
      stopLoss: sl,
      takeProfit: tp,
      exitPrice,
      stopDistancePct: stopPct,
      positionNotionalPct: DONCHIAN_SWING_PARAMS.baseRiskPerTradePct / stopPct,
      riskPct: DONCHIAN_SWING_PARAMS.baseRiskPerTradePct,
      holdBars,
      grossR,
      costR20bps: costR20,
      netR20bps: grossR - costR20,
      costR30bps: costR30,
      netR30bps: grossR - costR30,
      exitReason,
      split: splitFor(i),
      donchianHigh: donHi,
      donchianLow: donLo,
      emaFast: ema20[i]!,
      emaSlow: ema50[i]!,
      atr: a,
      adx: adx14[i]!
    });

    cooldownUntil = exitIdx;
  }

  return {
    symbol,
    acceptedBars: bars,
    trades,
    rejections,
    indicators: { ema20, ema50, atr14, adx14 }
  };
}

function calcPf(rs: readonly number[]): number {
  let wins = 0;
  let losses = 0;
  for (const r of rs) {
    if (r > 0) wins += r;
    else if (r < 0) losses += Math.abs(r);
  }
  if (losses === 0) return wins > 0 ? 99.0 : 0.0;
  return wins / losses;
}

function calcMaxDdPct(rs: readonly number[], riskPct = 0.01): number {
  let equity = 1.0;
  let peak = 1.0;
  let maxDd = 0.0;
  for (const r of rs) {
    equity *= Math.max(0.01, 1.0 + r * riskPct);
    if (equity > peak) peak = equity;
    const dd = (peak - equity) / peak;
    if (dd > maxDd) maxDd = dd;
  }
  return maxDd * 100.0;
}

function calcEffectiveSampleSize(trades: readonly DonchianTrade[]): { clusters: number; nEff: number } {
  if (trades.length === 0) return { clusters: 0, nEff: 0 };
  const clusters = new Map<number, number[]>();
  for (const t of trades) {
    const cid = Math.floor(t.entryTime / 14_400_000);
    const arr = clusters.get(cid) ?? [];
    arr.push(t.netR20bps);
    clusters.set(cid, arr);
  }
  const cCount = clusters.size;
  const nTotal = trades.length;
  const avgM = nTotal / Math.max(1, cCount);
  const allRs = trades.map((t) => t.netR20bps);
  const mu = allRs.reduce((a, b) => a + b, 0) / nTotal;
  const varTotal = allRs.reduce((acc, r) => acc + (r - mu) ** 2, 0) / Math.max(1, nTotal - 1);

  let icc = 0;
  if (cCount > 1 && varTotal > 0) {
    let betweenSum = 0;
    for (const vs of clusters.values()) {
      const m = vs.reduce((a, b) => a + b, 0) / vs.length;
      betweenSum += vs.length * (m - mu) ** 2;
    }
    const betweenVar = betweenSum / (cCount - 1);
    icc = Math.max(0, Math.min(0.95, (betweenVar - varTotal) / Math.max(1e-9, betweenVar + (avgM - 1) * varTotal)));
  }
  const deff = 1.0 + Math.max(0, avgM - 1) * icc;
  return { clusters: cCount, nEff: Math.round((nTotal / deff) * 10) / 10 };
}

/** Apply portfolio exposure caps (max 5 open, max 2 same-direction) and summarize metrics. */
export function evaluateDonchianPortfolio(
  symbolResults: readonly DonchianSymbolEvalResult[],
  maxOpen = DONCHIAN_SWING_PARAMS.maxOpenPositions,
  maxSameDir = DONCHIAN_SWING_PARAMS.maxSameDirectionPositions
): DonchianPortfolioResult {
  const rawTrades = symbolResults.flatMap((r) => r.trades);
  const rejections: DonchianRejectedEvent[] = symbolResults.flatMap((r) => r.rejections);

  const ordered = [...rawTrades].sort((a, b) => (a.entryTime !== b.entryTime ? a.entryTime - b.entryTime : a.symbol.localeCompare(b.symbol)));
  const cappedTrades: DonchianTrade[] = [];
  let active: DonchianTrade[] = [];

  for (const t of ordered) {
    active = active.filter((a) => a.exitTime > t.entryTime);
    if (active.length >= maxOpen) {
      rejections.push({ symbol: t.symbol, openTime: t.entryTime, reason: "PORTFOLIO_MAX_OPEN" });
      continue;
    }
    const sameDir = active.filter((a) => a.direction === t.direction).length;
    if (sameDir >= maxSameDir) {
      rejections.push({ symbol: t.symbol, openTime: t.entryTime, reason: "PORTFOLIO_MAX_SAME_DIR" });
      continue;
    }
    cappedTrades.push(t);
    active.push(t);
  }

  const gross = cappedTrades.map((t) => t.grossR);
  const r20 = cappedTrades.map((t) => t.netR20bps);
  const r30 = cappedTrades.map((t) => t.netR30bps);
  const oos20 = cappedTrades.filter((t) => t.split === "OOS").map((t) => t.netR20bps);
  const mean = (xs: readonly number[]) => (xs.length > 0 ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
  const dep = calcEffectiveSampleSize(cappedTrades);

  return {
    rawTrades,
    cappedTrades,
    rejections,
    summary: {
      rawCount: rawTrades.length,
      cappedCount: cappedTrades.length,
      trainCount: cappedTrades.filter((t) => t.split === "TRAIN").length,
      valCount: cappedTrades.filter((t) => t.split === "VAL").length,
      oosCount: oos20.length,
      clusters: dep.clusters,
      effectiveSampleSize: dep.nEff,
      grossExpectancyR: mean(gross),
      netExpectancy20bpsR: mean(r20),
      netExpectancy30bpsR: mean(r30),
      grossPf: calcPf(gross),
      netPf20bps: calcPf(r20),
      netPf30bps: calcPf(r30),
      oosNetExpectancy20bpsR: mean(oos20),
      oosNetPf20bps: calcPf(oos20),
      maxDrawdown20bpsPct: calcMaxDdPct(r20)
    }
  };
}
