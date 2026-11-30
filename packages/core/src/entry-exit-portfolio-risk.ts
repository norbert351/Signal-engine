import type { DonchianBarInput } from "./donchian-swing.js";
import type { Direction } from "./index.js";

export type EntryExcursionAnalysis = {
  executionContext: "HISTORICAL_BACKTEST" | "PROSPECTIVE_SHADOW";
  signalPrice: number;
  prospectiveEvalPrice: number;
  nextReferenceOpen: number | null;
  entryDelayMs: number;
  slippageVsSignalBps: number;
  slippageVsNextOpenBps: number | null;
  mfeR: number;
  maeR: number;
  mfePct: number;
  maePct: number;
};

export function analyzeEntryExecutionAndExcursion(input: {
  executionContext: "HISTORICAL_BACKTEST" | "PROSPECTIVE_SHADOW";
  direction: Direction;
  signalTimeMs: number;
  evalTimeMs: number;
  signalPrice: number;
  entryPrice: number;
  nextReferenceOpen?: number | null;
  stopDistance: number;
  subsequentBars: readonly DonchianBarInput[];
}): EntryExcursionAnalysis {
  const dirSign = input.direction === "LONG" ? 1 : -1;
  const slipSigBps =
    input.signalPrice > 0
      ? ((dirSign * (input.entryPrice - input.signalPrice)) / input.signalPrice) * 10_000
      : 0;
  const refOpen =
    input.nextReferenceOpen !== undefined && input.nextReferenceOpen !== null && input.nextReferenceOpen > 0
      ? input.nextReferenceOpen
      : null;
  const slipOpenBps =
    refOpen !== null ? ((dirSign * (input.entryPrice - refOpen)) / refOpen) * 10_000 : null;

  let maxFav = 0;
  let maxAdv = 0;
  for (const b of input.subsequentBars) {
    const fav = input.direction === "LONG" ? b.high - input.entryPrice : input.entryPrice - b.low;
    const adv = input.direction === "LONG" ? input.entryPrice - b.low : b.high - input.entryPrice;
    if (fav > maxFav) maxFav = fav;
    if (adv > maxAdv) maxAdv = adv;
  }

  const dist = Math.max(input.stopDistance, 1e-9);
  return {
    executionContext: input.executionContext,
    signalPrice: input.signalPrice,
    prospectiveEvalPrice: input.entryPrice,
    nextReferenceOpen: refOpen,
    entryDelayMs: Math.max(0, input.evalTimeMs - input.signalTimeMs),
    slippageVsSignalBps: Number(slipSigBps.toFixed(4)),
    slippageVsNextOpenBps: slipOpenBps !== null ? Number(slipOpenBps.toFixed(4)) : null,
    mfeR: Number((maxFav / dist).toFixed(4)),
    maeR: Number((maxAdv / dist).toFixed(4)),
    mfePct: input.entryPrice > 0 ? Number(((maxFav / input.entryPrice) * 100).toFixed(4)) : 0,
    maePct: input.entryPrice > 0 ? Number(((maxAdv / input.entryPrice) * 100).toFixed(4)) : 0
  };
}

export type ProgrammePortfolioTradeRecord = {
  symbol: string;
  strategyId: string;
  direction: Direction;
  entryTimeMs: number;
  exitTimeMs: number;
  riskPct: number;
  netR: number;
  sectorGroup?: string;
};

export type PortfolioRiskSummary = {
  totalTrades: number;
  maxConcurrentOpen: number;
  maxSameDirection: number;
  maxRiskPerPositionPct: number;
  netExpectancyR: number;
  maxDrawdownPct: number;
  topSymbol: string | null;
  topSymbolNetR: number;
  topSymbolPositiveSharePct: number;
  netExpectancyExcludingTopSymbolR: number;
  maxDrawdownExcludingTopSymbolPct: number;
  bySectorGroup: Record<string, { trades: number; netR: number }>;
};

export function evaluatePortfolioRiskAndConcentration(trades: readonly ProgrammePortfolioTradeRecord[]): PortfolioRiskSummary {
  const ordered = [...trades].sort((a, b) => a.entryTimeMs - b.entryTimeMs);
  let maxConcurrentOpen = 0;
  let maxSameDirection = 0;
  let maxRiskPerPositionPct = 0;

  for (const t of ordered) {
    if (t.riskPct > maxRiskPerPositionPct) maxRiskPerPositionPct = t.riskPct;
    const active = ordered.filter((o) => o.entryTimeMs <= t.entryTimeMs && o.exitTimeMs > t.entryTimeMs);
    if (active.length > maxConcurrentOpen) maxConcurrentOpen = active.length;
    const longCnt = active.filter((a) => a.direction === "LONG").length;
    const shortCnt = active.filter((a) => a.direction === "SHORT").length;
    maxSameDirection = Math.max(maxSameDirection, longCnt, shortCnt);
  }

  const calcDd = (xs: readonly ProgrammePortfolioTradeRecord[]) => {
    let eq = 1.0;
    let peak = 1.0;
    let maxDd = 0;
    for (const x of xs) {
      eq *= Math.max(0.01, 1 + x.netR * x.riskPct);
      if (eq > peak) peak = eq;
      const dd = (peak - eq) / peak;
      if (dd > maxDd) maxDd = dd;
    }
    return Number((maxDd * 100).toFixed(4));
  };

  const meanR = (xs: readonly ProgrammePortfolioTradeRecord[]) =>
    xs.length > 0 ? Number((xs.reduce((s, x) => s + x.netR, 0) / xs.length).toFixed(4)) : 0;

  const bySym = new Map<string, number>();
  const bySector: Record<string, { trades: number; netR: number }> = {};
  for (const t of ordered) {
    bySym.set(t.symbol, (bySym.get(t.symbol) ?? 0) + t.netR);
    const sec = t.sectorGroup ?? "CRYPTO_PERP";
    const cur = bySector[sec] ?? { trades: 0, netR: 0 };
    cur.trades += 1;
    cur.netR = Number((cur.netR + t.netR).toFixed(4));
    bySector[sec] = cur;
  }

  let topSymbol: string | null = null;
  let topSymbolNetR = -Infinity;
  let totalPosSymR = 0;
  for (const [sym, r] of bySym.entries()) {
    if (r > 0) totalPosSymR += r;
    if (r > topSymbolNetR) {
      topSymbolNetR = r;
      topSymbol = sym;
    }
  }
  if (topSymbol === null) topSymbolNetR = 0;

  const exTop = topSymbol ? ordered.filter((t) => t.symbol !== topSymbol) : ordered;

  return {
    totalTrades: ordered.length,
    maxConcurrentOpen,
    maxSameDirection,
    maxRiskPerPositionPct,
    netExpectancyR: meanR(ordered),
    maxDrawdownPct: calcDd(ordered),
    topSymbol,
    topSymbolNetR: Number(topSymbolNetR.toFixed(4)),
    topSymbolPositiveSharePct:
      totalPosSymR > 0 && topSymbolNetR > 0 ? Number(((topSymbolNetR / totalPosSymR) * 100).toFixed(2)) : 0,
    netExpectancyExcludingTopSymbolR: meanR(exTop),
    maxDrawdownExcludingTopSymbolPct: calcDd(exTop),
    bySectorGroup: bySector
  };
}
