import type { DonchianBarInput } from "./donchian-swing.js";
import {
  reconstructTradeExcursion,
  type ExcursionReconstructionResult
} from "./excursion-and-exit-regime.js";
import { runCanonicalClusterBootstrap } from "./pcg32-bootstrap.js";

export type ArchiveVerificationStatus =
  | "VERIFIED"
  | "VERIFIED_WITH_WARNINGS"
  | "CORRUPT"
  | "MISSING_OBJECT"
  | "INCOMPLETE"
  | "LEGACY_UNFROZEN"
  | "RESTORATION_FAILED";

export type ReconstructionPriorityTier =
  | "HIGH_RECONSTRUCTION_VALUE"
  | "MEDIUM_RECONSTRUCTION_VALUE"
  | "LOW_RECONSTRUCTION_VALUE"
  | "NOT_RESOLVABLE_WITH_AVAILABLE_DATA";

export type BoundedTradePriorityItem = {
  tradeId: string;
  strategyId: string;
  symbol: string;
  timeframe: string;
  exitReason: string;
  uncertaintyWidthR: number;
  estimated1mCandles: number;
  priorityTier: ReconstructionPriorityTier;
  priorityReason: string;
};

/**
 * Deterministic uncertainty prioritization for BOUNDED trades (never uses trade profitability).
 */
export function prioritizeBoundedTradesFor1m(
  trades: ReadonlyArray<{
    tradeId: string;
    strategyId: string;
    symbol: string;
    timeframe: "15m" | "1h" | "4h" | "1d";
    entryMs: number;
    exitMs: number;
    exitReason: string;
    mfeStatus: string;
    maeStatus: string;
    mfeLowerBoundR: number | null;
    mfeUpperBoundR: number | null;
    maeLowerBoundR: number | null;
    maeUpperBoundR: number | null;
  }>,
  maxBatchTrades = 500,
  maxTotal1mCandles = 100_000
): {
  totalBounded: number;
  selectedTrades: BoundedTradePriorityItem[];
  skippedOverBudget: number;
  estimatedTotal1mCandles: number;
} {
  const bounded = trades.filter((t) => t.mfeStatus === "BOUNDED" || t.maeStatus === "BOUNDED");
  const scored: BoundedTradePriorityItem[] = [];

  for (const t of bounded) {
    const mfeW =
      t.mfeUpperBoundR !== null && t.mfeLowerBoundR !== null
        ? Math.max(0, t.mfeUpperBoundR - t.mfeLowerBoundR)
        : 0;
    const maeW =
      t.maeUpperBoundR !== null && t.maeLowerBoundR !== null
        ? Math.max(0, t.maeUpperBoundR - t.maeLowerBoundR)
        : 0;
    const width = Number((mfeW + maeW).toFixed(4));
    const periodMin =
      t.timeframe === "15m" ? 15 : t.timeframe === "1h" ? 60 : t.timeframe === "4h" ? 240 : 1440;
    const est1m = Math.max(1, Math.floor((t.exitMs - t.entryMs) / 60_000) + periodMin);

    let priorityTier: ReconstructionPriorityTier = "LOW_RECONSTRUCTION_VALUE";
    let priorityReason = "Narrow bounded interval";
    if (width <= 0) {
      priorityTier = "NOT_RESOLVABLE_WITH_AVAILABLE_DATA";
      priorityReason = "Zero uncertainty width (already tight)";
    } else if (width >= 0.75 && est1m <= 5_000) {
      priorityTier = "HIGH_RECONSTRUCTION_VALUE";
      priorityReason = `High uncertainty width (${width}R) with compact 1m window (${est1m} bars)`;
    } else if (width >= 0.25) {
      priorityTier = "MEDIUM_RECONSTRUCTION_VALUE";
      priorityReason = `Moderate uncertainty width (${width}R)`;
    }

    scored.push({
      tradeId: t.tradeId,
      strategyId: t.strategyId,
      symbol: t.symbol,
      timeframe: t.timeframe,
      exitReason: t.exitReason,
      uncertaintyWidthR: width,
      estimated1mCandles: est1m,
      priorityTier,
      priorityReason
    });
  }

  scored.sort(
    (a, b) =>
      b.uncertaintyWidthR - a.uncertaintyWidthR ||
      a.estimated1mCandles - b.estimated1mCandles ||
      a.tradeId.localeCompare(b.tradeId)
  );

  const selected: BoundedTradePriorityItem[] = [];
  let candleBudgetUsed = 0;
  for (const item of scored) {
    if (item.priorityTier === "NOT_RESOLVABLE_WITH_AVAILABLE_DATA") continue;
    if (selected.length >= maxBatchTrades) break;
    if (candleBudgetUsed + item.estimated1mCandles > maxTotal1mCandles) continue;
    selected.push(item);
    candleBudgetUsed += item.estimated1mCandles;
  }

  return {
    totalBounded: bounded.length,
    selectedTrades: selected,
    skippedOverBudget: Math.max(0, bounded.length - selected.length),
    estimatedTotal1mCandles: candleBudgetUsed
  };
}

/**
 * Validates 1m candles against parent exit candle and resolves SL/TP exit-candle bounds
 * strictly without post-exit leakage (excursion-v3).
 */
export function reconstructExcursionWith1mCandles(input: {
  direction: "LONG" | "SHORT";
  entryPrice: number;
  initialStopPrice: number;
  targetPrice: number;
  entryTimeMs: number;
  exitTimeMs: number;
  exitReason: string;
  timeframe: "15m" | "1h" | "4h" | "1d";
  parentCandles: readonly DonchianBarInput[];
  oneMinCandles: readonly DonchianBarInput[];
}): ExcursionReconstructionResult & {
  excursionV3Status: "EXACT_VIA_1M" | "BOUNDED_1M_AMBIGUOUS" | "PARENT_FALLBACK";
  oneMinCandlesExamined: number;
  oneMinParentConsistent: boolean;
} {
  const base = reconstructTradeExcursion({
    direction: input.direction,
    entryPrice: input.entryPrice,
    initialStopPrice: input.initialStopPrice,
    targetPrice: input.targetPrice,
    entryTimeMs: input.entryTimeMs,
    exitTimeMs: input.exitTimeMs,
    exitReason: input.exitReason,
    timeframe: input.timeframe,
    candles: input.parentCandles
  });

  if (base.mfeStatus === "EXACT" && base.maeStatus === "EXACT") {
    return {
      ...base,
      excursionV3Status: "EXACT_VIA_1M",
      oneMinCandlesExamined: 0,
      oneMinParentConsistent: true
    };
  }

  const periodMs =
    input.timeframe === "15m"
      ? 900_000
      : input.timeframe === "1h"
        ? 3_600_000
        : input.timeframe === "4h"
          ? 14_400_000
          : 86_400_000;

  const exitBarEnd = input.exitTimeMs + periodMs - 1;
  const dedup1m = new Map<number, DonchianBarInput>();
  for (const c of input.oneMinCandles) {
    if (
      c.complete === false ||
      !Number.isFinite(c.openTime) ||
      c.openTime < input.entryTimeMs ||
      c.openTime > exitBarEnd ||
      c.high < c.low ||
      c.low <= 0
    ) {
      continue;
    }
    dedup1m.set(c.openTime, c);
  }
  const bars1m = Array.from(dedup1m.values()).sort((a, b) => a.openTime - b.openTime);

  const exitParent = input.parentCandles.find((p) => p.openTime === input.exitTimeMs);
  const exit1m = bars1m.filter((b) => b.openTime >= input.exitTimeMs && b.openTime <= exitBarEnd);
  if (bars1m.length === 0 || !exitParent || exit1m.length === 0) {
    return {
      ...base,
      excursionV3Status: "PARENT_FALLBACK",
      oneMinCandlesExamined: bars1m.length,
      oneMinParentConsistent: false
    };
  }

  const max1mExit = Math.max(...exit1m.map((b) => b.high));
  const min1mExit = Math.min(...exit1m.map((b) => b.low));
  const tol = exitParent.high * 1e-6;
  const parentConsistent = max1mExit <= exitParent.high + tol && min1mExit >= exitParent.low - tol;
  if (!parentConsistent) {
    return {
      ...base,
      excursionV3Status: "PARENT_FALLBACK",
      oneMinCandlesExamined: bars1m.length,
      oneMinParentConsistent: false
    };
  }

  const initialRisk = Math.abs(input.entryPrice - input.initialStopPrice);
  if (initialRisk <= 1e-12) {
    return {
      ...base,
      excursionV3Status: "PARENT_FALLBACK",
      oneMinCandlesExamined: bars1m.length,
      oneMinParentConsistent: true
    };
  }

  // Walk 1m bars chronologically up to the FIRST 1m bar that breaches SL or TP
  let maxHi = -Infinity;
  let minLo = Infinity;
  let resolvedAtIdx: number | null = null;
  let intrabar1mAmbiguous = false;

  for (let i = 0; i < bars1m.length; i++) {
    const b = bars1m[i]!;
    if (b.high > maxHi) maxHi = b.high;
    if (b.low < minLo) minLo = b.low;
    const hitSl =
      input.direction === "LONG" ? b.low <= input.initialStopPrice : b.high >= input.initialStopPrice;
    const hitTp =
      input.direction === "LONG" ? b.high >= input.targetPrice : b.low <= input.targetPrice;

    if (b.openTime >= input.exitTimeMs && (hitSl || hitTp)) {
      resolvedAtIdx = i;
      if (hitSl && hitTp) intrabar1mAmbiguous = true;
      break;
    }
  }

  if (resolvedAtIdx === null || intrabar1mAmbiguous) {
    return {
      ...base,
      excursionV3Status: "BOUNDED_1M_AMBIGUOUS",
      oneMinCandlesExamined: bars1m.length,
      oneMinParentConsistent: true
    };
  }

  const pre1m = bars1m.slice(0, resolvedAtIdx);
  const res1m = bars1m[resolvedAtIdx]!;
  const preHi = pre1m.length > 0 ? Math.max(...pre1m.map((b) => b.high)) : input.entryPrice;
  const preLo = pre1m.length > 0 ? Math.min(...pre1m.map((b) => b.low)) : input.entryPrice;
  const exitLevel = input.exitReason === "TP" ? input.targetPrice : input.initialStopPrice;

  let mfeLoR: number;
  let mfeHiR: number;
  let maeLoR: number;
  let maeHiR: number;
  let mfeExact = true;
  let maeExact = true;

  if (input.direction === "LONG") {
    if (input.exitReason === "TP") {
      mfeLoR = mfeHiR = Number((Math.max(0, exitLevel - input.entryPrice) / initialRisk).toFixed(4));
      maeLoR = Number((Math.max(0, input.entryPrice - preLo) / initialRisk).toFixed(4));
      maeHiR = Number((Math.max(0, input.entryPrice - Math.min(preLo, res1m.low)) / initialRisk).toFixed(4));
      maeExact = maeLoR === maeHiR;
    } else {
      maeLoR = maeHiR = Number((Math.max(0, input.entryPrice - exitLevel) / initialRisk).toFixed(4));
      mfeLoR = Number((Math.max(0, preHi - input.entryPrice) / initialRisk).toFixed(4));
      mfeHiR = Number((Math.max(0, Math.max(preHi, res1m.high) - input.entryPrice) / initialRisk).toFixed(4));
      mfeExact = mfeLoR === mfeHiR;
    }
  } else {
    if (input.exitReason === "TP") {
      mfeLoR = mfeHiR = Number((Math.max(0, input.entryPrice - exitLevel) / initialRisk).toFixed(4));
      maeLoR = Number((Math.max(0, preHi - input.entryPrice) / initialRisk).toFixed(4));
      maeHiR = Number((Math.max(0, Math.max(preHi, res1m.high) - input.entryPrice) / initialRisk).toFixed(4));
      maeExact = maeLoR === maeHiR;
    } else {
      maeLoR = maeHiR = Number((Math.max(0, exitLevel - input.entryPrice) / initialRisk).toFixed(4));
      mfeLoR = Number((Math.max(0, input.entryPrice - preLo) / initialRisk).toFixed(4));
      mfeHiR = Number((Math.max(0, input.entryPrice - Math.min(preLo, res1m.low)) / initialRisk).toFixed(4));
      mfeExact = mfeLoR === mfeHiR;
    }
  }

  const mfeStatus = mfeExact ? "EXACT" : "BOUNDED";
  const maeStatus = maeExact ? "EXACT" : "BOUNDED";
  const mfeR = mfeExact ? mfeLoR : null;
  const maeR = maeExact ? maeLoR : null;
  const mfeP = mfeR !== null ? Number((mfeR * initialRisk).toFixed(6)) : null;
  const maeP = maeR !== null ? Number((maeR * initialRisk).toFixed(6)) : null;

  return {
    ...base,
    mfePrice: mfeP,
    maePrice: maeP,
    mfeR,
    maeR,
    mfeStatus,
    maeStatus,
    mfeLowerBoundR: mfeLoR,
    mfeUpperBoundR: mfeHiR,
    maeLowerBoundR: maeLoR,
    maeUpperBoundR: maeHiR,
    reconstructionStatus: mfeExact && maeExact ? "RECONSTRUCTED" : "PARTIALLY_RECONSTRUCTED",
    excursionReason:
      mfeExact && maeExact
        ? "RESOLVED_VIA_1M_CANDLE_SEQUENCE"
        : "RESOLVED_EXIT_WITH_RESOLVING_1M_BAR_OPPOSITE_WICK_BOUNDED",
    excursionV3Status: mfeExact && maeExact ? "EXACT_VIA_1M" : "BOUNDED_1M_AMBIGUOUS",
    oneMinCandlesExamined: resolvedAtIdx + 1,
    oneMinParentConsistent: true
  };
}

export function runBootstrapStressSuite() {
  const seeds = [1, 42, 1337, 999999];
  const datasets: Array<{ name: string; clusters: number[][] }> = [
    { name: "independent_20", clusters: Array.from({ length: 20 }, (_, i) => [i % 2 === 0 ? 1.1 : -0.6]) },
    { name: "unequal_giant_cluster", clusters: [Array.from({ length: 25 }, () => -0.8), ...Array.from({ length: 9 }, () => [1.2])] },
    { name: "degenerate_all_equal", clusters: Array.from({ length: 12 }, () => [0.5, 0.5]) },
    { name: "all_negative", clusters: Array.from({ length: 15 }, (_, i) => [-0.4 - (i % 3) * 0.2]) },
    { name: "heavy_tailed_outlier", clusters: [...Array.from({ length: 19 }, () => [-0.2]), [12.5]] }
  ];

  const results: Array<{
    dataset: string;
    seed: number;
    mean: number | null;
    lowerBound: number | null;
    upperBound: number | null;
  }> = [];

  for (const ds of datasets) {
    for (const seed of seeds) {
      const b = runCanonicalClusterBootstrap({ clusters: ds.clusters, seed, seq: 1, iterations: 1000 });
      results.push({
        dataset: ds.name,
        seed,
        mean: b.mean,
        lowerBound: b.lowerBound,
        upperBound: b.upperBound
      });
    }
  }
  return { seedsTested: seeds, datasetCount: datasets.length, results };
}
