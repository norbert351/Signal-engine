import { describe, expect, it } from "vitest";
import { replayChronologicalEquity } from "./chronological-equity-replay.js";
import { evaluateDegradationFromTradeEvidence } from "./nextgen-continuous-validation.js";
import {
  appendTradeEvidenceCorrection,
  normalizeResearchTradeEvidence,
  validateTradeEvidenceBatch,
  type ResearchTradeEvidence
} from "./research-trade-evidence.js";
import {
  assignDeterministicTradeClusters,
  computeClusterAdjustedStatistics,
  evaluateClusterAdjustedRegimeStats
} from "./trade-clustering-and-stats.js";

function makeTrade(
  id: string,
  entryIso: string,
  exitIso: string,
  netReturnR: number,
  opts?: Partial<ResearchTradeEvidence>
): ResearchTradeEvidence {
  return normalizeResearchTradeEvidence({
    tradeId: id,
    strategyId: opts?.strategyId ?? "TEST-STRAT-1",
    strategyVersion: "1.0.0",
    experimentId: null,
    configHash: "deadbeef12345678",
    symbol: opts?.symbol ?? "BTCUSDT",
    timeframe: opts?.timeframe ?? "4h",
    direction: opts?.direction ?? "LONG",
    entryTimestamp: entryIso,
    exitTimestamp: exitIso,
    entryPrice: 50000,
    exitPrice: netReturnR > 0 ? 51000 : 49500,
    initialStopPrice: 49500,
    targetPrice: 51500,
    grossReturnR: Number((netReturnR + 0.05).toFixed(4)),
    netReturnR,
    feesR: 0.03,
    slippageR: 0.02,
    fundingR: 0.0,
    mfeR: null,
    maeR: null,
    entryRegime: opts?.entryRegime ?? "TREND_UP",
    exitRegime: null,
    entrySignalId: null,
    evidenceSnapshotId: null,
    clusterId: null,
    split: opts?.split ?? "OOS",
    outcome: netReturnR > 0 ? "WIN" : "LOSS",
    evidenceSource: "UNIT_TEST",
    createdAt: exitIso,
    ...opts
  });
}

describe("Trade-Level Evidence, Replay, Clustering & Cluster Statistics", () => {
  it("validates trade evidence, rejects duplicates, marks invalid/incomplete, and audits corrections", () => {
    const t1 = makeTrade("t1", "2026-01-01T00:00:00Z", "2026-01-01T04:00:00Z", 1.2);
    const tDup = makeTrade("t1", "2026-01-01T00:00:00Z", "2026-01-01T04:00:00Z", 1.2);
    const tInvalid = makeTrade("t2", "2026-01-02T04:00:00Z", "2026-01-02T00:00:00Z", 1.0); // entry after exit
    const tOpen = normalizeResearchTradeEvidence({
      ...t1,
      tradeId: "t3",
      exitTimestamp: null,
      exitPrice: null,
      grossReturnR: null,
      netReturnR: null,
      outcome: "OPEN"
    });

    const batch = validateTradeEvidenceBatch([t1, tDup, tInvalid, tOpen]);
    expect(batch.rejectedDuplicates).toHaveLength(1);
    expect(batch.closedCount).toBe(1);
    expect(batch.invalidCount).toBe(1);
    expect(batch.openCount).toBe(1);

    const corrected = appendTradeEvidenceCorrection(t1, {
      correctedAt: "2026-01-02T00:00:00Z",
      reason: "Fee adjustment audit",
      field: "netReturnR",
      newValue: 1.15
    });
    expect(corrected.netReturnR).toBe(1.15);
    expect(corrected.immutableHash).toBe(t1.immutableHash);
    expect(corrected.corrections[0]!.previousValue).toBe(1.2);
  });

  it("replays equity chronologically and enforces overlapping position caps", () => {
    const trades = [
      makeTrade("t1", "2026-01-01T00:00:00Z", "2026-01-01T12:00:00Z", 1.5, { symbol: "BTCUSDT" }),
      makeTrade("t2", "2026-01-01T01:00:00Z", "2026-01-01T10:00:00Z", -1.0, { symbol: "ETHUSDT" }),
      // 3rd simultaneous LONG should be excluded when maxSameDirection=2
      makeTrade("t3", "2026-01-01T02:00:00Z", "2026-01-01T09:00:00Z", 2.0, { symbol: "SOLUSDT" }),
      makeTrade("t4", "2026-01-02T00:00:00Z", "2026-01-02T08:00:00Z", 0.8, { symbol: "BTCUSDT" })
    ];

    const replay = replayChronologicalEquity({
      trades,
      maxConcurrentOpen: 5,
      maxSameDirection: 2
    });

    expect(replay.hypotheticalOnly).toBe(true);
    expect(replay.actualAccountExposureKnown).toBe(false);
    expect(replay.acceptedTradeCount).toBe(3);
    expect(replay.excludedTradeCount).toBe(1);
    expect(replay.exclusionReasons["PORTFOLIO_SAME_DIRECTION_CAP"]).toBe(1);
    expect(replay.equityCurve).toHaveLength(3);
    // Chronological by exit: t2 (10:00), t1 (12:00), t4 (next day)
    expect(replay.equityCurve.map((p) => p.tradeId)).toEqual(["t2", "t1", "t4"]);
    expect(replay.maxDrawdownPct).toBeGreaterThan(0);
  });

  it("clusters trades deterministically and computes reproducible cluster-adjusted bootstrap CIs", () => {
    const baseMs = Date.UTC(2026, 0, 1, 0, 0, 0);
    // 36 trades across 12 distinct 4h windows (3 trades per cluster)
    const trades = Array.from({ length: 36 }, (_, i) => {
      const clusterIdx = Math.floor(i / 3);
      const entryMs = baseMs + clusterIdx * 8 * 3_600_000 + (i % 3) * 10 * 60_000;
      const exitMs = entryMs + 2 * 3_600_000;
      return makeTrade(
        `tr-${i}`,
        new Date(entryMs).toISOString(),
        new Date(exitMs).toISOString(),
        i % 4 === 0 ? -0.6 : 0.8,
        { symbol: ["BTCUSDT", "ETHUSDT", "SOLUSDT"][i % 3]!, entryRegime: "TREND_UP" }
      );
    });

    const c1 = assignDeterministicTradeClusters({ trades, method: "TIME_WINDOW" });
    expect(c1.clusterCount).toBe(12);
    expect(c1.avgTradesPerCluster).toBe(3);

    const s1 = computeClusterAdjustedStatistics({
      strategyId: "TEST-STRAT-1",
      regime: "TREND_UP",
      trades,
      clusterMethod: "TIME_WINDOW",
      seed: 42
    });
    const s2 = computeClusterAdjustedStatistics({
      strategyId: "TEST-STRAT-1",
      regime: "TREND_UP",
      trades,
      clusterMethod: "TIME_WINDOW",
      seed: 42
    });

    expect(s1).toEqual(s2);
    expect(s1.clusterCount).toBe(12);
    expect(s1.evidenceStatus).toBe("ADEQUATE");
    expect(s1.lowerBound).not.toBeNull();

    // If 20 trades fall into only 2 clusters (<5), regime compatibility must downgrade to INSUFFICIENT_EVIDENCE
    const concentrated = Array.from({ length: 20 }, (_, i) => {
      const entryMs = baseMs + (i % 2) * 24 * 3_600_000;
      return makeTrade(
        `conc-${i}`,
        new Date(entryMs).toISOString(),
        new Date(entryMs + 3_600_000).toISOString(),
        1.0,
        { entryRegime: "RANGE" }
      );
    });
    const regStats = evaluateClusterAdjustedRegimeStats({
      strategyId: "TEST-STRAT-1",
      trades: concentrated
    });
    expect(regStats[0]!.status).toBe("INSUFFICIENT_EVIDENCE");
  });

  it("integrates chronological trade evidence into continuous degradation evaluation", () => {
    const baseMs = Date.UTC(2026, 0, 1, 0, 0, 0);
    const trades: ResearchTradeEvidence[] = [
      ...Array.from({ length: 20 }, (_, i) => {
        const ms = baseMs + i * 12 * 3_600_000;
        return makeTrade(`tv-${i}`, new Date(ms).toISOString(), new Date(ms + 3_600_000).toISOString(), 0.3, { split: "TRAIN" });
      }),
      ...Array.from({ length: 35 }, (_, i) => {
        const ms = baseMs + (30 + i) * 12 * 3_600_000;
        return makeTrade(`oos-${i}`, new Date(ms).toISOString(), new Date(ms + 3_600_000).toISOString(), -0.2, { split: "OOS" });
      })
    ];

    const res = evaluateDegradationFromTradeEvidence({
      strategyId: "TEST-STRAT-1",
      configHash: "deadbeef12345678",
      trades,
      dataQualityScore: 95,
      previouslyQualified: true
    });

    expect(res.degradation.severity).toBe("CRITICAL");
    expect(res.degradation.edgeHistoryState).toBe("PROVEN_EDGE_DEGRADED");
    expect(res.oosReplay.acceptedTradeCount).toBe(35);
    expect(res.clusterStats.clusterCount).toBe(35);
  });
});
