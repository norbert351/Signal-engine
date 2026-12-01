import { analyzeTradeDependence } from "./dependence-analysis.js";
import type { RegimeCompatibilityStatus, StrategyRegimeCompatibility } from "./nextgen-strategy-intelligence.js";
import { deterministicHexHash } from "./news-intelligence.js";
import type { ResearchTradeEvidence } from "./research-trade-evidence.js";

export type ClusterMethod = "TIME_WINDOW" | "MARKET_EVENT" | "SYMBOL_OVERLAP" | "HYBRID_CAUSAL";

export type ClusterAssignmentRecord = {
  tradeId: string;
  clusterId: string;
  clusterMethod: ClusterMethod;
  clusterVersion: "cluster-v1";
  assignedAt: string;
  inputEvidence: {
    entryTimestamp: string;
    symbol: string;
    direction: "LONG" | "SHORT";
    entryRegime: string | null;
  };
  quality: "ASSIGNED" | "UNKNOWN";
};

export type ClusterSummaryReport = {
  clusterMethod: ClusterMethod;
  clusterVersion: "cluster-v1";
  rawTradeCount: number;
  clusterCount: number;
  unknownClusterCount: number;
  avgTradesPerCluster: number;
  largestClusterSize: number;
  clusterConcentrationPct: number;
  assignments: ClusterAssignmentRecord[];
};

export type ClusterAdjustedStatistics = {
  strategyId: string;
  regime: string | null;
  rawTradeCount: number;
  clusterCount: number;
  effectiveSampleSize: number | null;
  equalSizeNEff?: number | null;
  effectiveSampleSizeMethod?: "UNEQUAL_CLUSTER_KISH_DEFF" | "INSUFFICIENT_CLUSTERS";
  meanNetR: number | null;
  medianNetR: number | null;
  standardError: number | null;
  confidenceLevel: number;
  lowerBound: number | null;
  upperBound: number | null;
  method: "CLUSTER_BOOTSTRAP_MULBERRY32" | "INSUFFICIENT_CLUSTERS";
  clusterMethod: ClusterMethod;
  bootstrapIterations: number | null;
  seed: number;
  evidenceStatus: "ADEQUATE" | "LIMITED" | "INSUFFICIENT" | "UNAVAILABLE";
  assumptions: string[];
  warnings: string[];
};

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function round4(n: number): number {
  return Number(n.toFixed(4));
}

export function assignDeterministicTradeClusters(input: {
  trades: readonly ResearchTradeEvidence[];
  method?: ClusterMethod;
  windowMs?: number;
  assignedAt?: string;
}): ClusterSummaryReport {
  const method = input.method ?? "TIME_WINDOW";
  const windowMs = input.windowMs ?? 4 * 3_600_000;
  const assignedAt = input.assignedAt ?? "1970-01-01T00:00:00.000Z";

  const ordered = [...input.trades].sort(
    (a, b) => Date.parse(a.entryTimestamp) - Date.parse(b.entryTimestamp) || a.tradeId.localeCompare(b.tradeId)
  );

  const assignments: ClusterAssignmentRecord[] = [];
  const clusterSizes = new Map<string, number>();
  let unknownCount = 0;

  // Track active symbol overlap cluster IDs
  const activeSymbolEnd = new Map<string, { exitMs: number; clusterId: string }>();

  for (const t of ordered) {
    const entryMs = Date.parse(t.entryTimestamp);
    const exitMs = t.exitTimestamp ? Date.parse(t.exitTimestamp) : entryMs;
    let clusterId = "UNKNOWN";
    let quality: "ASSIGNED" | "UNKNOWN" = "ASSIGNED";

    if (!Number.isFinite(entryMs)) {
      quality = "UNKNOWN";
      unknownCount += 1;
    } else if (method === "TIME_WINDOW") {
      const bucket = Math.floor(entryMs / windowMs);
      clusterId = `tw-${windowMs}-${bucket}`;
    } else if (method === "MARKET_EVENT") {
      if (!t.entryRegime) {
        quality = "UNKNOWN";
        unknownCount += 1;
      } else {
        const bucket = Math.floor(entryMs / windowMs);
        clusterId = `me-${t.entryRegime}-${t.direction}-${bucket}`;
      }
    } else if (method === "SYMBOL_OVERLAP") {
      const prev = activeSymbolEnd.get(t.symbol);
      if (prev && entryMs < prev.exitMs) {
        clusterId = prev.clusterId;
        if (exitMs > prev.exitMs) activeSymbolEnd.set(t.symbol, { exitMs, clusterId });
      } else {
        clusterId = `so-${t.symbol}-${entryMs}`;
        activeSymbolEnd.set(t.symbol, { exitMs, clusterId });
      }
    } else {
      // HYBRID_CAUSAL: combine time-window + direction + regime if present
      const bucket = Math.floor(entryMs / windowMs);
      const reg = t.entryRegime ?? "ANY";
      clusterId = `hc-${deterministicHexHash(`${bucket}:${t.direction}:${reg}`).slice(0, 10)}`;
    }

    clusterSizes.set(clusterId, (clusterSizes.get(clusterId) ?? 0) + 1);
    assignments.push({
      tradeId: t.tradeId,
      clusterId,
      clusterMethod: method,
      clusterVersion: "cluster-v1",
      assignedAt,
      inputEvidence: {
        entryTimestamp: t.entryTimestamp,
        symbol: t.symbol,
        direction: t.direction,
        entryRegime: t.entryRegime
      },
      quality
    });
  }

  const counts = Array.from(clusterSizes.values());
  const rawTradeCount = ordered.length;
  const clusterCount = clusterSizes.size;
  const largestClusterSize = counts.length > 0 ? Math.max(...counts) : 0;

  return {
    clusterMethod: method,
    clusterVersion: "cluster-v1",
    rawTradeCount,
    clusterCount,
    unknownClusterCount: unknownCount,
    avgTradesPerCluster: clusterCount > 0 ? Number((rawTradeCount / clusterCount).toFixed(2)) : 0,
    largestClusterSize,
    clusterConcentrationPct:
      rawTradeCount > 0 ? Number(((largestClusterSize / rawTradeCount) * 100).toFixed(2)) : 0,
    assignments
  };
}

export function computeClusterAdjustedStatistics(input: {
  strategyId: string;
  regime: string | null;
  trades: readonly ResearchTradeEvidence[];
  clusterMethod?: ClusterMethod;
  windowMs?: number;
  bootstrapIterations?: number;
  seed?: number;
  confidenceLevel?: number;
}): ClusterAdjustedStatistics {
  const clusterMethod = input.clusterMethod ?? "TIME_WINDOW";
  const bootstrapIterations = input.bootstrapIterations ?? 1000;
  const seed = input.seed ?? 42;
  const confidenceLevel = input.confidenceLevel ?? 0.95;

  const closed = input.trades.filter(
    (t) =>
      t.lifecycleStatus === "CLOSED" &&
      t.netReturnR !== null &&
      Number.isFinite(t.netReturnR) &&
      Number.isFinite(Date.parse(t.entryTimestamp))
  );

  if (closed.length === 0) {
    return {
      strategyId: input.strategyId,
      regime: input.regime,
      rawTradeCount: 0,
      clusterCount: 0,
      effectiveSampleSize: null,
      meanNetR: null,
      medianNetR: null,
      standardError: null,
      confidenceLevel,
      lowerBound: null,
      upperBound: null,
      method: "INSUFFICIENT_CLUSTERS",
      clusterMethod,
      bootstrapIterations: null,
      seed,
      evidenceStatus: "UNAVAILABLE",
      assumptions: ["CLOSED trades with finite netReturnR required"],
      warnings: ["NO_CLOSED_TRADES_AVAILABLE"]
    };
  }

  const clustering = assignDeterministicTradeClusters({
    trades: closed,
    method: clusterMethod,
    ...(input.windowMs !== undefined ? { windowMs: input.windowMs } : {})
  });
  const assignMap = new Map(clustering.assignments.map((a) => [a.tradeId, a.clusterId]));

  const clusterGroups = new Map<string, number[]>();
  const allNetR: number[] = [];
  for (const t of closed) {
    const cid = assignMap.get(t.tradeId) ?? "UNKNOWN";
    const arr = clusterGroups.get(cid) ?? [];
    arr.push(t.netReturnR!);
    clusterGroups.set(cid, arr);
    allNetR.push(t.netReturnR!);
  }

  const rawMean = allNetR.reduce((a, b) => a + b, 0) / allNetR.length;
  const sortedR = [...allNetR].sort((a, b) => a - b);
  const mid = Math.floor(sortedR.length / 2);
  const medianNetR =
    sortedR.length % 2 === 1 ? sortedR[mid]! : (sortedR[mid - 1]! + sortedR[mid]!) / 2;

  const dep = analyzeTradeDependence({
    trades: closed.map((t) => ({
      signalKey: t.tradeId,
      eventKey: assignMap.get(t.tradeId) ?? t.tradeId,
      symbol: t.symbol,
      entryTimestamp: Date.parse(t.entryTimestamp),
      netR: t.netReturnR!
    })),
    clusterWindowMs: input.windowMs ?? 4 * 3_600_000,
    resamples: Math.min(500, bootstrapIterations)
  });

  const clusters = Array.from(clusterGroups.values());
  const cCount = clusters.length;
  const warnings: string[] = [];
  if (clustering.unknownClusterCount > 0) {
    warnings.push(`UNKNOWN_CLUSTERS:${clustering.unknownClusterCount}`);
  }

  if (cCount < 5) {
    warnings.push(`TOO_FEW_CLUSTERS:${cCount}<5`);
    return {
      strategyId: input.strategyId,
      regime: input.regime,
      rawTradeCount: closed.length,
      clusterCount: cCount,
      effectiveSampleSize: null,
      meanNetR: round4(rawMean),
      medianNetR: round4(medianNetR),
      standardError: null,
      confidenceLevel,
      lowerBound: null,
      upperBound: null,
      method: "INSUFFICIENT_CLUSTERS",
      clusterMethod,
      bootstrapIterations: null,
      seed,
      evidenceStatus: "INSUFFICIENT",
      assumptions: ["Minimum 5 independent clusters required for cluster bootstrap"],
      warnings
    };
  }

  // Deterministic cluster bootstrap preserving within-cluster trade dependence
  const rng = mulberry32(seed);
  const bootMeans: number[] = [];
  for (let b = 0; b < bootstrapIterations; b++) {
    let sum = 0;
    let cnt = 0;
    for (let k = 0; k < cCount; k++) {
      const idx = Math.floor(rng() * cCount);
      const grp = clusters[idx]!;
      for (const r of grp) {
        sum += r;
        cnt += 1;
      }
    }
    bootMeans.push(cnt > 0 ? sum / cnt : 0);
  }
  bootMeans.sort((a, b) => a - b);

  const alpha = (1 - confidenceLevel) / 2;
  const loIdx = Math.max(0, Math.floor(alpha * bootstrapIterations));
  const hiIdx = Math.min(bootstrapIterations - 1, Math.floor((1 - alpha) * bootstrapIterations));
  const bootMeanAvg = bootMeans.reduce((a, b) => a + b, 0) / bootMeans.length;
  const se = Math.sqrt(
    bootMeans.reduce((s, m) => s + (m - bootMeanAvg) ** 2, 0) / Math.max(1, bootMeans.length - 1)
  );

  const equalSizeNEff = Number(Math.min(closed.length, Math.max(1, dep.effectiveSampleSize)).toFixed(1));
  // Unequal-cluster-size Kish design-effect adjustment: deff = 1 + ((cv^2 + 1) * m_bar - 1) * icc
  const sizes = clusters.map((g) => g.length);
  const avgSize = closed.length / cCount;
  const sizeVar =
    cCount > 1 ? sizes.reduce((s, m) => s + (m - avgSize) ** 2, 0) / (cCount - 1) : 0;
  const cv2 = avgSize > 0 ? sizeVar / (avgSize * avgSize) : 0;
  const icc = Math.max(0, Math.min(0.95, dep.intraClusterCorrelationProxy));
  const deff = 1 + Math.max(0, (cv2 + 1) * avgSize - 1) * icc;
  const rawNEff = closed.length / Math.max(1, deff);
  const nEff = Number(Math.max(Math.min(closed.length, cCount), Math.min(closed.length, rawNEff)).toFixed(1));

  let evidenceStatus: ClusterAdjustedStatistics["evidenceStatus"] = "ADEQUATE";
  if (closed.length < 15 || cCount < 5 || nEff < 15) {
    evidenceStatus = "INSUFFICIENT";
    warnings.push(`INSUFFICIENT_EFFECTIVE_SAMPLE:raw=${closed.length},clusters=${cCount},nEff=${nEff}`);
  } else if (closed.length < 30 || cCount < 10 || nEff < 20) {
    evidenceStatus = "LIMITED";
    warnings.push(`LIMITED_CLUSTER_EVIDENCE:clusters=${cCount},nEff=${nEff}`);
  }

  return {
    strategyId: input.strategyId,
    regime: input.regime,
    rawTradeCount: closed.length,
    clusterCount: cCount,
    effectiveSampleSize: nEff,
    equalSizeNEff,
    effectiveSampleSizeMethod: "UNEQUAL_CLUSTER_KISH_DEFF",
    meanNetR: round4(rawMean),
    medianNetR: round4(medianNetR),
    standardError: round4(se),
    confidenceLevel,
    lowerBound: round4(bootMeans[loIdx]!),
    upperBound: round4(bootMeans[hiIdx]!),
    method: "CLUSTER_BOOTSTRAP_MULBERRY32",
    clusterMethod,
    bootstrapIterations,
    seed,
    evidenceStatus,
    assumptions: [
      `Clusters formed via ${clusterMethod}`,
      `Within-cluster dependence preserved across ${bootstrapIterations} resamples (seed=${seed})`,
      `Bounded unequal-cluster Kish design effect: deff=1+((cv^2+1)*m_bar-1)*icc`
    ],
    warnings
  };
}

export type ClusterAdjustedRegimeCompatibility = StrategyRegimeCompatibility & {
  clusterCount: number;
  effectiveSampleSize: number | null;
  evidenceStatus: ClusterAdjustedStatistics["evidenceStatus"];
  clusterMethod: ClusterMethod;
};

/**
 * Evaluates regime compatibility using cluster-adjusted CIs and effective sample size.
 * A regime with rawTrades >= 15 but < minClusters or nEff < minTrades is downgraded to INSUFFICIENT_EVIDENCE.
 */
export function evaluateClusterAdjustedRegimeStats(input: {
  strategyId: string;
  trades: readonly ResearchTradeEvidence[];
  clusterMethod?: ClusterMethod;
  minRegimeTrades?: number;
  minRegimeClusters?: number;
  seed?: number;
}): ClusterAdjustedRegimeCompatibility[] {
  const minTrades = input.minRegimeTrades ?? 15;
  const minClusters = input.minRegimeClusters ?? 5;
  const clusterMethod = input.clusterMethod ?? "TIME_WINDOW";

  const byRegime = new Map<string, ResearchTradeEvidence[]>();
  for (const t of input.trades) {
    if (t.lifecycleStatus !== "CLOSED" || t.netReturnR === null) continue;
    const reg = t.entryRegime ?? "UNKNOWN";
    const list = byRegime.get(reg) ?? [];
    list.push(t);
    byRegime.set(reg, list);
  }

  const results: ClusterAdjustedRegimeCompatibility[] = [];
  for (const [regime, list] of byRegime.entries()) {
    const stats = computeClusterAdjustedStatistics({
      strategyId: input.strategyId,
      regime,
      trades: list,
      clusterMethod,
      seed: input.seed ?? 42
    });
    const nets = list.map((t) => t.netReturnR!);
    const wins = nets.filter((r) => r > 0);
    const losses = nets.filter((r) => r < 0);
    const gw = wins.reduce((a, b) => a + b, 0);
    const gl = Math.abs(losses.reduce((a, b) => a + b, 0));
    const pf = gl > 0 ? gw / gl : gw > 0 ? 99 : 0;
    const winRate = wins.length / nets.length;
    const mean = stats.meanNetR ?? 0;

    let peak = 0;
    let eq = 0;
    let maxDd = 0;
    for (const r of nets) {
      eq += r;
      if (eq > peak) peak = eq;
      const dd = peak - eq;
      if (dd > maxDd) maxDd = dd;
    }

    const sufficient =
      list.length >= minTrades &&
      stats.clusterCount >= minClusters &&
      (stats.effectiveSampleSize ?? 0) >= minTrades;

    let status: RegimeCompatibilityStatus = "INSUFFICIENT_EVIDENCE";
    let rationale = `Insufficient independent evidence (trades=${list.length}, clusters=${stats.clusterCount}, nEff=${stats.effectiveSampleSize ?? "null"}).`;

    if (sufficient) {
      if (mean > 0.05 && pf >= 1.15 && (stats.lowerBound === null || stats.lowerBound > -0.05)) {
        status = "SUPPORTED";
        rationale = `Cluster-adjusted expectancy ${round4(mean)}R (CI [${stats.lowerBound}, ${stats.upperBound}], clusters=${stats.clusterCount}, nEff=${stats.effectiveSampleSize}).`;
      } else if (mean < -0.02 || pf < 0.95) {
        status = "UNSUPPORTED";
        rationale = `Negative/sub-breakeven expectancy ${round4(mean)}R (PF ${round4(pf)}, clusters=${stats.clusterCount}).`;
      } else {
        status = "NEUTRAL";
        rationale = `Borderline expectancy ${round4(mean)}R (PF ${round4(pf)}, clusters=${stats.clusterCount}).`;
      }
    }

    results.push({
      regime,
      status,
      trades: list.length,
      sampleSufficient: sufficient,
      minRequiredTrades: minTrades,
      expectancyR: round4(mean),
      profitFactor: round4(pf),
      maxDrawdownPct: round4(maxDd),
      winRate: round4(winRate),
      ci95: stats.lowerBound !== null && stats.upperBound !== null ? [stats.lowerBound, stats.upperBound] : null,
      rationale,
      clusterCount: stats.clusterCount,
      effectiveSampleSize: stats.effectiveSampleSize,
      evidenceStatus: stats.evidenceStatus,
      clusterMethod
    });
  }

  return results.sort((a, b) => a.regime.localeCompare(b.regime));
}
