import type { Direction } from "./index.js";

export type PortfolioTradeRecord = {
  id: string;
  symbol: string;
  strategyKey: string;
  timeframe: string;
  direction: Direction;
  entryTimestamp: number;
  exitTimestamp: number;
  grossReturnPct: number;
  netReturnPct: number;
  realizedR: number;
  netR: number;
  resolved: boolean;
  ambiguous: boolean;
  clusterId?: string;
  regime?: string;
  status?: string;
};

export type PortfolioSimulationConfig = {
  initialCapital: number;
  riskPerTradePct: number;
  maxConcurrentPositions: number | null;
  onePerSymbol: boolean;
  maxSameDirection?: number | null;
  maxPerCluster?: number | null;
  cooldownAfterConsecutiveLosses?: number | null;
  cooldownDurationMs?: number | null;
};

export type DrawdownEventRecord = {
  peakTimestamp: number;
  troughTimestamp: number;
  recoveryTimestamp: number | null;
  peakEquity: number;
  troughEquity: number;
  drawdownPct: number;
  durationToTroughHours: number;
  recoveryDurationHours: number | null;
  totalUnderWaterHours: number;
  contributingSymbols: string[];
  tradeCountInDrawdown: number;
};

export type PortfolioEquityPoint = {
  timestamp: number;
  equity: number;
  peakEquity: number;
  drawdownPct: number;
  openPositions: number;
  tradeId: string;
};

export type PortfolioSimulationResult = {
  config: PortfolioSimulationConfig;
  eligibleSignals: number;
  acceptedPositions: number;
  rejectedSignals: number;
  completedPositions: number;
  ambiguousExcluded: number;
  openExcluded: number;
  opportunityLossR: number;
  unsized: {
    avgGrossReturnPct: number;
    avgNetReturnPct: number;
  };
  individualTradeR: {
    winRatePct: number;
    profitFactor: number;
    avgNetR: number;
    medianNetR: number;
    expectancyR: number;
  };
  sizedPortfolio: {
    initialCapital: number;
    finalEquity: number;
    peakEquity: number;
    compoundedReturnPct: number;
    maxConcurrencyObserved: number;
    avgConcurrencyObserved: number;
  };
  drawdown: {
    maxDrawdownPct: number;
    avgDrawdownPct: number;
    medianDrawdownPct: number;
    maxDrawdownDurationHours: number;
    maxRecoveryDurationHours: number;
    timeUnderWaterPct: number;
    worstDailyLossPct: number;
    worstWeeklyLossPct: number;
    worstMonthlyLossPct: number;
    longestLosingStreak: number;
    largestConsecutiveLossClusterR: number;
    drawdownEvents: DrawdownEventRecord[];
  };
  equityCurve: PortfolioEquityPoint[];
  acceptedTrades: PortfolioTradeRecord[];
  rejectedTrades: PortfolioTradeRecord[];
  actualUserAccountExposureKnown: false;
};

function median(values: number[]): number {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

export function simulateChronologicalPortfolio(
  trades: PortfolioTradeRecord[],
  config: PortfolioSimulationConfig
): PortfolioSimulationResult {
  const ambiguousExcluded = trades.filter((t) => t.ambiguous).length;
  const openExcluded = trades.filter((t) => !t.resolved && !t.ambiguous).length;

  const eligible = trades
    .filter((t) => t.resolved && !t.ambiguous && Number.isFinite(t.entryTimestamp) && Number.isFinite(t.exitTimestamp))
    .sort((a, b) => a.entryTimestamp - b.entryTimestamp || a.exitTimestamp - b.exitTimestamp || a.id.localeCompare(b.id));

  const openPositions: PortfolioTradeRecord[] = [];
  const accepted: PortfolioTradeRecord[] = [];
  const rejected: PortfolioTradeRecord[] = [];
  const lossStreakBySymbol = new Map<string, number>();
  const cooldownUntilBySymbol = new Map<string, number>();
  let maxConcurrencyObserved = 0;
  let concurrencySum = 0;

  for (const candidate of eligible) {
    // Release positions that exited on or before candidate.entryTimestamp and update consecutive-loss cooldowns
    for (let i = openPositions.length - 1; i >= 0; i--) {
      const closedPos = openPositions[i]!;
      if (closedPos.exitTimestamp <= candidate.entryTimestamp) {
        openPositions.splice(i, 1);
        if (config.cooldownAfterConsecutiveLosses && config.cooldownAfterConsecutiveLosses > 0 && config.cooldownDurationMs) {
          if (closedPos.netR <= 0) {
            const streak = (lossStreakBySymbol.get(closedPos.symbol) ?? 0) + 1;
            lossStreakBySymbol.set(closedPos.symbol, streak);
            if (streak >= config.cooldownAfterConsecutiveLosses) {
              cooldownUntilBySymbol.set(closedPos.symbol, closedPos.exitTimestamp + config.cooldownDurationMs);
            }
          } else {
            lossStreakBySymbol.set(closedPos.symbol, 0);
          }
        }
      }
    }

    let reject = false;
    const cooldownUntil = cooldownUntilBySymbol.get(candidate.symbol);
    if (cooldownUntil !== undefined && candidate.entryTimestamp < cooldownUntil) {
      reject = true;
    }
    if (!reject && config.maxConcurrentPositions !== null && openPositions.length >= config.maxConcurrentPositions) {
      reject = true;
    }
    if (!reject && config.onePerSymbol && openPositions.some((p) => p.symbol === candidate.symbol)) {
      reject = true;
    }
    if (!reject && config.maxSameDirection !== undefined && config.maxSameDirection !== null) {
      const dirCount = openPositions.filter((p) => p.direction === candidate.direction).length;
      if (dirCount >= config.maxSameDirection) reject = true;
    }
    if (!reject && config.maxPerCluster !== undefined && config.maxPerCluster !== null && candidate.clusterId) {
      const clusterCount = openPositions.filter((p) => p.clusterId === candidate.clusterId).length;
      if (clusterCount >= config.maxPerCluster) reject = true;
    }

    if (reject) {
      rejected.push(candidate);
    } else {
      openPositions.push(candidate);
      accepted.push(candidate);
      concurrencySum += openPositions.length;
      if (openPositions.length > maxConcurrencyObserved) {
        maxConcurrencyObserved = openPositions.length;
      }
    }
  }

  // Chronological exit-ordered equity curve
  const byExit = [...accepted].sort(
    (a, b) => a.exitTimestamp - b.exitTimestamp || a.entryTimestamp - b.entryTimestamp || a.id.localeCompare(b.id)
  );

  let equity = config.initialCapital;
  let peakEquity = config.initialCapital;
  let peakTimestamp = byExit[0]?.entryTimestamp ?? 0;
  const equityCurve: PortfolioEquityPoint[] = [];
  const drawdownPctSamples: number[] = [];

  let maxDrawdownPct = 0;
  let longestLosingStreak = 0;
  let curLosingStreak = 0;
  let largestLossClusterR = 0;
  let curLossClusterR = 0;

  let curDdPeakEquity = config.initialCapital;
  let curDdPeakTs = byExit[0]?.entryTimestamp ?? 0;
  let curDdTroughEquity = config.initialCapital;
  let curDdTroughTs = curDdPeakTs;
  let curDdSymbols = new Set<string>();
  let curDdTrades = 0;
  let inDrawdown = false;
  const drawdownEvents: DrawdownEventRecord[] = [];

  const dailyPnl = new Map<string, { startEq: number; pnl: number }>();
  const weeklyPnl = new Map<string, { startEq: number; pnl: number }>();
  const monthlyPnl = new Map<string, { startEq: number; pnl: number }>();

  let winCount = 0;
  let grossWinR = 0;
  let grossLossAbsR = 0;
  let sumNetR = 0;
  let sumGrossPct = 0;
  let sumNetPct = 0;
  const netRs: number[] = [];
  let underWaterTrades = 0;

  for (const t of byExit) {
    const tradeRiskFrac = config.riskPerTradePct / 100;
    const pnlAmount = equity * tradeRiskFrac * t.netR;
    const prevEquity = equity;
    equity = Math.max(0.01, equity + pnlAmount);

    const d = new Date(t.exitTimestamp);
    const dayKey = d.toISOString().slice(0, 10);
    const monthKey = d.toISOString().slice(0, 7);
    const weekStart = new Date(t.exitTimestamp - d.getUTCDay() * 86_400_000).toISOString().slice(0, 10);

    for (const [map, key] of [
      [dailyPnl, dayKey],
      [weeklyPnl, weekStart],
      [monthlyPnl, monthKey]
    ] as const) {
      const cur = map.get(key);
      if (!cur) map.set(key, { startEq: prevEquity, pnl: pnlAmount });
      else cur.pnl += pnlAmount;
    }

    sumGrossPct += t.grossReturnPct;
    sumNetPct += t.netReturnPct;
    sumNetR += t.netR;
    netRs.push(t.netR);

    if (t.netR > 0) {
      winCount += 1;
      grossWinR += t.netR;
      curLosingStreak = 0;
      curLossClusterR = 0;
    } else {
      grossLossAbsR += Math.abs(t.netR);
      curLosingStreak += 1;
      curLossClusterR += Math.abs(t.netR);
      if (curLosingStreak > longestLosingStreak) longestLosingStreak = curLosingStreak;
      if (curLossClusterR > largestLossClusterR) largestLossClusterR = curLossClusterR;
    }

    if (equity >= peakEquity) {
      if (inDrawdown) {
        drawdownEvents.push({
          peakTimestamp: curDdPeakTs,
          troughTimestamp: curDdTroughTs,
          recoveryTimestamp: t.exitTimestamp,
          peakEquity: Number(curDdPeakEquity.toFixed(2)),
          troughEquity: Number(curDdTroughEquity.toFixed(2)),
          drawdownPct: Number((((curDdPeakEquity - curDdTroughEquity) / curDdPeakEquity) * 100).toFixed(4)),
          durationToTroughHours: Number((Math.max(0, curDdTroughTs - curDdPeakTs) / 3_600_000).toFixed(2)),
          recoveryDurationHours: Number((Math.max(0, t.exitTimestamp - curDdTroughTs) / 3_600_000).toFixed(2)),
          totalUnderWaterHours: Number((Math.max(0, t.exitTimestamp - curDdPeakTs) / 3_600_000).toFixed(2)),
          contributingSymbols: [...curDdSymbols].sort(),
          tradeCountInDrawdown: curDdTrades
        });
        inDrawdown = false;
      }
      peakEquity = equity;
      peakTimestamp = t.exitTimestamp;
    } else {
      underWaterTrades += 1;
      if (!inDrawdown) {
        inDrawdown = true;
        curDdPeakEquity = peakEquity;
        curDdPeakTs = peakTimestamp;
        curDdTroughEquity = equity;
        curDdTroughTs = t.exitTimestamp;
        curDdSymbols = new Set([t.symbol]);
        curDdTrades = 1;
      } else {
        curDdSymbols.add(t.symbol);
        curDdTrades += 1;
        if (equity < curDdTroughEquity) {
          curDdTroughEquity = equity;
          curDdTroughTs = t.exitTimestamp;
        }
      }
    }

    const ddPct = peakEquity > 0 ? ((peakEquity - equity) / peakEquity) * 100 : 0;
    drawdownPctSamples.push(ddPct);
    if (ddPct > maxDrawdownPct) maxDrawdownPct = ddPct;

    const openNow = accepted.filter((p) => p.entryTimestamp <= t.exitTimestamp && p.exitTimestamp > t.exitTimestamp).length;
    equityCurve.push({
      timestamp: t.exitTimestamp,
      equity: Number(equity.toFixed(2)),
      peakEquity: Number(peakEquity.toFixed(2)),
      drawdownPct: Number(ddPct.toFixed(4)),
      openPositions: openNow,
      tradeId: t.id
    });
  }

  if (inDrawdown) {
    const endTs = byExit.at(-1)?.exitTimestamp ?? curDdTroughTs;
    drawdownEvents.push({
      peakTimestamp: curDdPeakTs,
      troughTimestamp: curDdTroughTs,
      recoveryTimestamp: null,
      peakEquity: Number(curDdPeakEquity.toFixed(2)),
      troughEquity: Number(curDdTroughEquity.toFixed(2)),
      drawdownPct: Number((((curDdPeakEquity - curDdTroughEquity) / curDdPeakEquity) * 100).toFixed(4)),
      durationToTroughHours: Number((Math.max(0, curDdTroughTs - curDdPeakTs) / 3_600_000).toFixed(2)),
      recoveryDurationHours: null,
      totalUnderWaterHours: Number((Math.max(0, endTs - curDdPeakTs) / 3_600_000).toFixed(2)),
      contributingSymbols: [...curDdSymbols].sort(),
      tradeCountInDrawdown: curDdTrades
    });
  }

  const worstPeriodLoss = (m: Map<string, { startEq: number; pnl: number }>): number => {
    let worst = 0;
    for (const v of m.values()) {
      const pct = v.startEq > 0 ? (v.pnl / v.startEq) * 100 : 0;
      if (pct < worst) worst = pct;
    }
    return Number(Math.abs(worst).toFixed(4));
  };

  const n = byExit.length;
  const maxDrawdownDurationHours = drawdownEvents.reduce((mx, d) => Math.max(mx, d.totalUnderWaterHours), 0);
  const maxRecoveryDurationHours = drawdownEvents.reduce((mx, d) => Math.max(mx, d.recoveryDurationHours ?? 0), 0);
  const opportunityLossR = rejected.reduce((s, r) => s + r.netR, 0);

  return {
    config,
    eligibleSignals: eligible.length,
    acceptedPositions: accepted.length,
    rejectedSignals: rejected.length,
    completedPositions: n,
    ambiguousExcluded,
    openExcluded,
    opportunityLossR: Number(opportunityLossR.toFixed(4)),
    unsized: {
      avgGrossReturnPct: n > 0 ? Number((sumGrossPct / n).toFixed(4)) : 0,
      avgNetReturnPct: n > 0 ? Number((sumNetPct / n).toFixed(4)) : 0
    },
    individualTradeR: {
      winRatePct: n > 0 ? Number(((winCount / n) * 100).toFixed(2)) : 0,
      profitFactor: grossLossAbsR > 0 ? Number((grossWinR / grossLossAbsR).toFixed(4)) : grossWinR > 0 ? 999 : 0,
      avgNetR: n > 0 ? Number((sumNetR / n).toFixed(4)) : 0,
      medianNetR: Number(median(netRs).toFixed(4)),
      expectancyR: n > 0 ? Number((sumNetR / n).toFixed(4)) : 0
    },
    sizedPortfolio: {
      initialCapital: config.initialCapital,
      finalEquity: Number(equity.toFixed(2)),
      peakEquity: Number(peakEquity.toFixed(2)),
      compoundedReturnPct: Number((((equity - config.initialCapital) / config.initialCapital) * 100).toFixed(2)),
      maxConcurrencyObserved,
      avgConcurrencyObserved: accepted.length > 0 ? Number((concurrencySum / accepted.length).toFixed(2)) : 0
    },
    drawdown: {
      maxDrawdownPct: Number(maxDrawdownPct.toFixed(4)),
      avgDrawdownPct:
        drawdownPctSamples.length > 0
          ? Number((drawdownPctSamples.reduce((s, v) => s + v, 0) / drawdownPctSamples.length).toFixed(4))
          : 0,
      medianDrawdownPct: Number(median(drawdownPctSamples).toFixed(4)),
      maxDrawdownDurationHours: Number(maxDrawdownDurationHours.toFixed(2)),
      maxRecoveryDurationHours: Number(maxRecoveryDurationHours.toFixed(2)),
      timeUnderWaterPct: n > 0 ? Number(((underWaterTrades / n) * 100).toFixed(2)) : 0,
      worstDailyLossPct: worstPeriodLoss(dailyPnl),
      worstWeeklyLossPct: worstPeriodLoss(weeklyPnl),
      worstMonthlyLossPct: worstPeriodLoss(monthlyPnl),
      longestLosingStreak,
      largestConsecutiveLossClusterR: Number(largestLossClusterR.toFixed(4)),
      drawdownEvents: drawdownEvents.sort((a, b) => b.drawdownPct - a.drawdownPct)
    },
    equityCurve,
    acceptedTrades: accepted,
    rejectedTrades: rejected,
    actualUserAccountExposureKnown: false
  };
}
