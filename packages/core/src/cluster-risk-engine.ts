import type { CrashClusterSeverity } from "./crash-cluster.js";
import type { PortfolioTradeRecord } from "./portfolio-accounting.js";

export type ClusterAwareTradeInput = PortfolioTradeRecord & {
  clusterId: string;
  clusterSeverity?: CrashClusterSeverity;
  entryAtrPct?: number;
  btcCorrelation?: number | null;
  maeR?: number;
};

export type ClusterAwareRiskConfig = {
  initialCapital: number;
  baseRiskPerTradePct: number;
  maxConcurrentPositions: number | null;
  onePerSymbol: boolean;
  cooldownAfterConsecutiveLosses?: number | null;
  cooldownDurationMs?: number | null;
  maxPerCluster?: number | null;
  onePerSymbolPerCluster?: boolean;
  clusterRiskBudgetR?: number | null;
  minScaledRiskPct?: number;
  sequentialClusterWindowMs?: number | null;
  clusterLossCooldownMs?: number | null;
  clusterLossCooldownMinSeverity?: CrashClusterSeverity;
  volatilitySizing?: {
    enabled: boolean;
    baselineAtrPct: number;
    minScale: number;
    maxScale: number;
  };
  correlationExposure?: {
    enabled: boolean;
    minCorrThreshold: number;
  };
};

export type AcceptedSizedTrade = ClusterAwareTradeInput & {
  allocatedRiskPct: number;
  allocatedRiskR: number;
  clusterEntryOrder: number;
};

export type ClusterEntryOrderStats = {
  orderLabel: string;
  trades: number;
  winRatePct: number;
  avgNetR: number;
  profitFactor: number;
};

export type ClusterAwarePortfolioResult = {
  config: ClusterAwareRiskConfig;
  eligibleSignals: number;
  acceptedPositions: number;
  rejectedSignals: number;
  rejectionBreakdown: Record<string, number>;
  individualTradeR: {
    winRatePct: number;
    profitFactor: number;
    avgNetR: number;
    expectancyR: number;
  };
  sizedPortfolio: {
    initialCapital: number;
    finalEquity: number;
    peakEquity: number;
    compoundedReturnPct: number;
    maxConcurrencyObserved: number;
    maxClusterConcurrencyObserved: number;
    maxClusterRiskRObserved: number;
    maxAggregateRiskPctObserved: number;
  };
  drawdown: {
    maxDrawdownPct: number;
    maxDrawdownDurationHours: number;
    maxRecoveryDurationHours: number;
    longestLosingStreak: number;
  };
  entryOrderAnalysis: ClusterEntryOrderStats[];
  acceptedTrades: AcceptedSizedTrade[];
  rejectedTrades: ClusterAwareTradeInput[];
  equityCurve: Array<{ timestamp: number; equity: number; drawdownPct: number; tradeId: string }>;
  actualUserAccountExposureKnown: false;
};

const SEVERITY_RANK: Record<CrashClusterSeverity, number> = {
  LOW: 1,
  MODERATE: 2,
  HIGH: 3,
  EXTREME: 4
};

function calcPf(rs: number[]): number {
  let gp = 0;
  let gl = 0;
  for (const r of rs) {
    if (r > 0) gp += r;
    else gl += Math.abs(r);
  }
  if (gl === 0) return gp > 0 ? 999 : 0;
  return Number((gp / gl).toFixed(4));
}

export function simulateClusterAwarePortfolio(
  trades: ClusterAwareTradeInput[],
  config: ClusterAwareRiskConfig
): ClusterAwarePortfolioResult {
  const eligible = trades
    .filter((t) => t.resolved && !t.ambiguous && Number.isFinite(t.entryTimestamp) && Number.isFinite(t.exitTimestamp))
    .sort((a, b) => a.entryTimestamp - b.entryTimestamp || a.exitTimestamp - b.exitTimestamp || a.id.localeCompare(b.id));

  const openPositions: AcceptedSizedTrade[] = [];
  const accepted: AcceptedSizedTrade[] = [];
  const rejected: ClusterAwareTradeInput[] = [];
  const rejectionBreakdown: Record<string, number> = {};

  const incReject = (reason: string) => {
    rejectionBreakdown[reason] = (rejectionBreakdown[reason] ?? 0) + 1;
  };

  const lossStreakBySymbol = new Map<string, number>();
  const cooldownUntilBySymbol = new Map<string, number>();
  const clusterLastEntryTs = new Map<string, number>();
  const clusterEntryCount = new Map<string, number>();
  const clusterSymbolsEntered = new Map<string, Set<string>>();
  const clusterCooldownUntil = new Map<string, number>();

  let maxConcurrencyObserved = 0;
  let maxClusterConcurrencyObserved = 0;
  let maxClusterRiskRObserved = 0;
  let maxAggregateRiskPctObserved = 0;

  for (const cand of eligible) {
    for (let i = openPositions.length - 1; i >= 0; i--) {
      const closed = openPositions[i]!;
      if (closed.exitTimestamp <= cand.entryTimestamp) {
        openPositions.splice(i, 1);
        if (config.cooldownAfterConsecutiveLosses && config.cooldownAfterConsecutiveLosses > 0 && config.cooldownDurationMs) {
          if (closed.netR <= 0) {
            const streak = (lossStreakBySymbol.get(closed.symbol) ?? 0) + 1;
            lossStreakBySymbol.set(closed.symbol, streak);
            if (streak >= config.cooldownAfterConsecutiveLosses) {
              cooldownUntilBySymbol.set(closed.symbol, closed.exitTimestamp + config.cooldownDurationMs);
            }
          } else {
            lossStreakBySymbol.set(closed.symbol, 0);
          }
        }
        if (config.clusterLossCooldownMs && config.clusterLossCooldownMs > 0 && closed.netR <= 0) {
          const minSev = SEVERITY_RANK[config.clusterLossCooldownMinSeverity ?? "HIGH"];
          const curSev = SEVERITY_RANK[closed.clusterSeverity ?? "LOW"];
          if (curSev >= minSev) {
            clusterCooldownUntil.set(closed.clusterId, closed.exitTimestamp + config.clusterLossCooldownMs);
          }
        }
      }
    }

    let rejectReason: string | null = null;
    const symCd = cooldownUntilBySymbol.get(cand.symbol);
    if (symCd !== undefined && cand.entryTimestamp < symCd) {
      rejectReason = "symbol_loss_cooldown";
    }
    const clCd = clusterCooldownUntil.get(cand.clusterId);
    if (!rejectReason && clCd !== undefined && cand.entryTimestamp < clCd) {
      rejectReason = "cluster_loss_cooldown";
    }
    if (!rejectReason && config.maxConcurrentPositions !== null && openPositions.length >= config.maxConcurrentPositions) {
      rejectReason = "max_concurrent_positions";
    }
    if (!rejectReason && config.onePerSymbol && openPositions.some((p) => p.symbol === cand.symbol)) {
      rejectReason = "one_per_symbol";
    }
    if (!rejectReason && config.onePerSymbolPerCluster) {
      const enteredSyms = clusterSymbolsEntered.get(cand.clusterId);
      if (enteredSyms?.has(cand.symbol)) rejectReason = "one_per_symbol_per_cluster";
    }

    const openInCluster = openPositions.filter((p) => p.clusterId === cand.clusterId);
    if (!rejectReason && config.maxPerCluster !== undefined && config.maxPerCluster !== null && openInCluster.length >= config.maxPerCluster) {
      rejectReason = "max_per_cluster";
    }

    if (!rejectReason && config.sequentialClusterWindowMs && config.sequentialClusterWindowMs > 0) {
      const lastCluTs = clusterLastEntryTs.get(cand.clusterId);
      if (lastCluTs !== undefined && cand.entryTimestamp - lastCluTs < config.sequentialClusterWindowMs) {
        rejectReason = "sequential_cluster_spacing";
      }
    }

    let riskPct = Math.max(0.01, config.baseRiskPerTradePct);
    if (!rejectReason && config.volatilitySizing?.enabled && cand.entryAtrPct && cand.entryAtrPct > 0) {
      const rawScale = config.volatilitySizing.baselineAtrPct / cand.entryAtrPct;
      const clamped = Math.max(config.volatilitySizing.minScale, Math.min(config.volatilitySizing.maxScale, rawScale));
      riskPct = riskPct * clamped;
    }

    if (!rejectReason && config.correlationExposure?.enabled) {
      const corr = cand.btcCorrelation ?? 0.7;
      if (corr >= config.correlationExposure.minCorrThreshold && openPositions.length > 0) {
        const sameDirOpen = openPositions.filter((p) => p.direction === cand.direction).length;
        if (sameDirOpen > 0) {
          riskPct = riskPct / Math.sqrt(1 + corr * sameDirOpen);
        }
      }
    }

    if (!rejectReason && config.clusterRiskBudgetR !== undefined && config.clusterRiskBudgetR !== null) {
      const usedR = openInCluster.reduce((s, p) => s + p.allocatedRiskR, 0);
      const remainingR = config.clusterRiskBudgetR - usedR;
      const minRiskPct = config.minScaledRiskPct ?? 0.15;
      const maxAllowedPct = remainingR * config.baseRiskPerTradePct;
      if (maxAllowedPct < minRiskPct) {
        rejectReason = "cluster_risk_budget_exhausted";
      } else {
        riskPct = Math.min(riskPct, maxAllowedPct);
      }
    }

    if (rejectReason) {
      incReject(rejectReason);
      rejected.push(cand);
      continue;
    }

    const orderNum = (clusterEntryCount.get(cand.clusterId) ?? 0) + 1;
    clusterEntryCount.set(cand.clusterId, orderNum);
    clusterLastEntryTs.set(cand.clusterId, cand.entryTimestamp);
    if (!clusterSymbolsEntered.has(cand.clusterId)) clusterSymbolsEntered.set(cand.clusterId, new Set());
    clusterSymbolsEntered.get(cand.clusterId)!.add(cand.symbol);

    const allocatedRiskR = riskPct / config.baseRiskPerTradePct;
    const acceptedItem: AcceptedSizedTrade = {
      ...cand,
      allocatedRiskPct: Number(riskPct.toFixed(4)),
      allocatedRiskR: Number(allocatedRiskR.toFixed(4)),
      clusterEntryOrder: orderNum
    };
    openPositions.push(acceptedItem);
    accepted.push(acceptedItem);

    maxConcurrencyObserved = Math.max(maxConcurrencyObserved, openPositions.length);
    const cluCountNow = openInCluster.length + 1;
    maxClusterConcurrencyObserved = Math.max(maxClusterConcurrencyObserved, cluCountNow);
    const cluRiskRNow = openInCluster.reduce((s, p) => s + p.allocatedRiskR, 0) + allocatedRiskR;
    maxClusterRiskRObserved = Math.max(maxClusterRiskRObserved, cluRiskRNow);
    const aggRiskPct = openPositions.reduce((s, p) => s + p.allocatedRiskPct, 0);
    maxAggregateRiskPctObserved = Math.max(maxAggregateRiskPctObserved, aggRiskPct);
  }

  const byExit = [...accepted].sort(
    (a, b) => a.exitTimestamp - b.exitTimestamp || a.entryTimestamp - b.entryTimestamp || a.id.localeCompare(b.id)
  );

  let equity = config.initialCapital;
  let peakEquity = config.initialCapital;
  let peakTs = byExit[0]?.entryTimestamp ?? 0;
  let maxDdPct = 0;
  let maxDdDurHours = 0;
  let maxRecDurHours = 0;
  let longestLosingStreak = 0;
  let curStreak = 0;
  let ddPeakTs = peakTs;
  let ddTroughTs = peakTs;
  let inDd = false;

  const equityCurve: Array<{ timestamp: number; equity: number; drawdownPct: number; tradeId: string }> = [];
  const rawRs: number[] = [];

  for (const t of byExit) {
    const pnl = equity * (t.allocatedRiskPct / 100) * t.netR;
    equity = Math.max(0.01, equity + pnl);
    rawRs.push(t.netR);

    if (t.netR > 0) {
      curStreak = 0;
    } else {
      curStreak += 1;
      longestLosingStreak = Math.max(longestLosingStreak, curStreak);
    }

    if (equity >= peakEquity) {
      if (inDd) {
        const recHours = (t.exitTimestamp - ddTroughTs) / 3_600_000;
        maxRecDurHours = Math.max(maxRecDurHours, recHours);
        inDd = false;
      }
      peakEquity = equity;
      peakTs = t.exitTimestamp;
    } else {
      const dd = ((peakEquity - equity) / peakEquity) * 100;
      if (!inDd) {
        inDd = true;
        ddPeakTs = peakTs;
        ddTroughTs = t.exitTimestamp;
      }
      if (dd > maxDdPct) {
        maxDdPct = dd;
        ddTroughTs = t.exitTimestamp;
      }
      maxDdDurHours = Math.max(maxDdDurHours, (t.exitTimestamp - ddPeakTs) / 3_600_000);
    }

    const curDd = peakEquity > 0 ? ((peakEquity - equity) / peakEquity) * 100 : 0;
    equityCurve.push({
      timestamp: t.exitTimestamp,
      equity: Number(equity.toFixed(2)),
      drawdownPct: Number(curDd.toFixed(4)),
      tradeId: t.id
    });
  }

  const wins = rawRs.filter((r) => r > 0).length;
  const avgNetR = rawRs.length ? Number((rawRs.reduce((a, b) => a + b, 0) / rawRs.length).toFixed(4)) : 0;

  const orderBuckets = new Map<string, number[]>();
  for (const t of accepted) {
    const label = t.clusterEntryOrder === 1 ? "1st" : t.clusterEntryOrder === 2 ? "2nd" : "3rd+";
    if (!orderBuckets.has(label)) orderBuckets.set(label, []);
    orderBuckets.get(label)!.push(t.netR);
  }
  const entryOrderAnalysis: ClusterEntryOrderStats[] = ["1st", "2nd", "3rd+"].map((lbl) => {
    const arr = orderBuckets.get(lbl) ?? [];
    const w = arr.filter((r) => r > 0).length;
    return {
      orderLabel: lbl,
      trades: arr.length,
      winRatePct: arr.length ? Number(((w / arr.length) * 100).toFixed(2)) : 0,
      avgNetR: arr.length ? Number((arr.reduce((a, b) => a + b, 0) / arr.length).toFixed(4)) : 0,
      profitFactor: calcPf(arr)
    };
  });

  return {
    config,
    eligibleSignals: eligible.length,
    acceptedPositions: accepted.length,
    rejectedSignals: rejected.length,
    rejectionBreakdown,
    individualTradeR: {
      winRatePct: rawRs.length ? Number(((wins / rawRs.length) * 100).toFixed(2)) : 0,
      profitFactor: calcPf(rawRs),
      avgNetR,
      expectancyR: avgNetR
    },
    sizedPortfolio: {
      initialCapital: config.initialCapital,
      finalEquity: Number(equity.toFixed(2)),
      peakEquity: Number(peakEquity.toFixed(2)),
      compoundedReturnPct: Number((((equity - config.initialCapital) / config.initialCapital) * 100).toFixed(2)),
      maxConcurrencyObserved,
      maxClusterConcurrencyObserved,
      maxClusterRiskRObserved: Number(maxClusterRiskRObserved.toFixed(4)),
      maxAggregateRiskPctObserved: Number(maxAggregateRiskPctObserved.toFixed(4))
    },
    drawdown: {
      maxDrawdownPct: Number(maxDdPct.toFixed(4)),
      maxDrawdownDurationHours: Number(maxDdDurHours.toFixed(2)),
      maxRecoveryDurationHours: Number(maxRecDurHours.toFixed(2)),
      longestLosingStreak
    },
    entryOrderAnalysis,
    acceptedTrades: accepted,
    rejectedTrades: rejected,
    equityCurve,
    actualUserAccountExposureKnown: false
  };
}
