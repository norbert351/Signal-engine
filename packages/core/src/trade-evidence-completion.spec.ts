import { describe, expect, it } from "vitest";
import { replayChronologicalEquity } from "./chronological-equity-replay.js";
import type { DonchianBarInput } from "./donchian-swing.js";
import {
  reconstructCausalExitRegime,
  reconstructTradeExcursion
} from "./excursion-and-exit-regime.js";
import {
  normalizeResearchTradeEvidence,
  type ResearchTradeEvidence
} from "./research-trade-evidence.js";
import { computeClusterAdjustedStatistics } from "./trade-clustering-and-stats.js";

function makeBar(openTime: number, o: number, h: number, l: number, c: number, periodMs = 3_600_000): DonchianBarInput {
  return {
    openTime,
    closeTime: openTime + periodMs - 1,
    open: o,
    high: h,
    low: l,
    close: c,
    volume: 1000,
    complete: true
  };
}

function makeClosedTrade(
  id: string,
  entryIso: string,
  exitIso: string,
  netReturnR: number,
  opts?: Partial<ResearchTradeEvidence>
): ResearchTradeEvidence {
  return normalizeResearchTradeEvidence({
    tradeId: id,
    strategyId: "ADV-TEST",
    strategyVersion: "1.0.0",
    experimentId: null,
    configHash: "abc123",
    symbol: opts?.symbol ?? "BTCUSDT",
    timeframe: opts?.timeframe ?? "1h",
    direction: opts?.direction ?? "LONG",
    entryTimestamp: entryIso,
    exitTimestamp: exitIso,
    entryPrice: 100,
    exitPrice: netReturnR > 0 ? 102 : 98,
    initialStopPrice: 98,
    targetPrice: 104,
    grossReturnR: netReturnR,
    netReturnR,
    feesR: 0,
    slippageR: 0,
    fundingR: 0,
    mfeR: null,
    maeR: null,
    entryRegime: "TREND_UP",
    exitRegime: null,
    entrySignalId: null,
    evidenceSnapshotId: null,
    clusterId: null,
    split: "OOS",
    outcome: netReturnR > 0 ? "WIN" : "LOSS",
    evidenceSource: "ADVERSARIAL_FIXTURE",
    createdAt: exitIso,
    ...opts
  });
}

describe("Workstream B: MFE/MAE & Causal Exit Regime Reconstruction", () => {
  const h = 3_600_000;
  const t0 = Date.UTC(2026, 0, 1, 0, 0, 0);

  it("reconstructs LONG and SHORT MFE/MAE strictly within [entry, exit] ignoring pre-entry & post-exit spikes", () => {
    const candles: DonchianBarInput[] = [
      makeBar(t0 - h, 100, 999, 1, 100), // pre-entry spike: MUST be excluded
      makeBar(t0, 100, 103, 99, 102),
      makeBar(t0 + h, 102, 106, 98.5, 105),
      makeBar(t0 + 2 * h, 105, 105.5, 101, 104),
      makeBar(t0 + 3 * h, 104, 999, 1, 104) // post-exit spike: MUST be excluded
    ];

    const longRes = reconstructTradeExcursion({
      direction: "LONG",
      entryPrice: 100,
      initialStopPrice: 98, // initial risk = 2
      targetPrice: 110,
      entryTimeMs: t0,
      exitTimeMs: t0 + 2 * h,
      exitReason: "TIME",
      timeframe: "1h",
      candles
    });

    expect(longRes.reconstructionStatus).toBe("RECONSTRUCTED");
    expect(longRes.sourceCandleCount).toBe(3);
    expect(longRes.mfePrice).toBe(6); // 106 - 100
    expect(longRes.maePrice).toBe(1.5); // 100 - 98.5
    expect(longRes.mfeR).toBe(3); // 6 / 2
    expect(longRes.maeR).toBe(0.75); // 1.5 / 2

    const shortRes = reconstructTradeExcursion({
      direction: "SHORT",
      entryPrice: 100,
      initialStopPrice: 102, // initial risk = 2
      targetPrice: 94,
      entryTimeMs: t0,
      exitTimeMs: t0 + 2 * h,
      exitReason: "TIME",
      timeframe: "1h",
      candles
    });
    expect(shortRes.mfePrice).toBe(1.5); // 100 - 98.5
    expect(shortRes.maePrice).toBe(6); // 106 - 100
    expect(shortRes.mfeR).toBe(0.75);
    expect(shortRes.maeR).toBe(3);
  });

  it("flags INTRABAR_ORDER_AMBIGUOUS, PARTIALLY_RECONSTRUCTED on missing candles, and INVALID on zero risk", () => {
    const amb = reconstructTradeExcursion({
      direction: "LONG",
      entryPrice: 100,
      initialStopPrice: 98,
      targetPrice: 104,
      entryTimeMs: t0,
      exitTimeMs: t0,
      exitReason: "AMBIGUOUS_SL",
      timeframe: "1h",
      candles: [makeBar(t0, 100, 105, 97, 99)]
    });
    expect(amb.reconstructionStatus).toBe("INTRABAR_ORDER_AMBIGUOUS");

    const gap = reconstructTradeExcursion({
      direction: "LONG",
      entryPrice: 100,
      initialStopPrice: 98,
      entryTimeMs: t0,
      exitTimeMs: t0 + 3 * h,
      timeframe: "1h",
      candles: [makeBar(t0, 100, 101, 99, 100), makeBar(t0 + 3 * h, 100, 102, 99, 101)]
    });
    expect(gap.reconstructionStatus).toBe("PARTIALLY_RECONSTRUCTED");
    expect(gap.missingCandleCount).toBe(2);

    const zeroRisk = reconstructTradeExcursion({
      direction: "LONG",
      entryPrice: 100,
      initialStopPrice: 100,
      entryTimeMs: t0,
      exitTimeMs: t0 + h,
      timeframe: "1h",
      candles: [makeBar(t0, 100, 101, 99, 100)]
    });
    expect(zeroRisk.reconstructionStatus).toBe("INVALID_TRADE_LIFECYCLE");
  });

  it("reconstructs causal exit regime with zero future candle leakage", () => {
    const full = Array.from({ length: 90 }, (_, i) =>
      makeBar(t0 + i * h, 100 + i * 0.5, 101 + i * 0.5, 99 + i * 0.5, 100.4 + i * 0.5)
    );
    const exitMs = full[69]!.closeTime!;
    const prefix = full.slice(0, 70);
    // Crash bars after exitMs
    for (let i = 70; i < full.length; i++) {
      full[i] = makeBar(t0 + i * h, 20, 25, 10, 15);
    }

    const rFull = reconstructCausalExitRegime({ symbol: "BTCUSDT", timeframe: "1h", exitTimeMs: exitMs, candles: full });
    const rPref = reconstructCausalExitRegime({ symbol: "BTCUSDT", timeframe: "1h", exitTimeMs: exitMs, candles: prefix });
    expect(rFull).toEqual(rPref);
    expect(rFull.exitRegimeStatus).toBe("RECONSTRUCTED");
    expect(rFull.exitRegime).not.toBeNull();
  });
});

describe("Workstream C: Adversarial Replay & Unequal Cluster Statistics Audit", () => {
  it("handles simultaneous entries/exits, 5-open/2-same-dir caps, and rejects high-profit overflow trades", () => {
    const trades: ResearchTradeEvidence[] = [
      // 5 concurrent positions (2 LONG, 2 SHORT, 1 LONG rejected? Wait: 2 LONG + 2 SHORT = 4; 3rd LONG rejected!)
      makeClosedTrade("l1", "2026-01-01T00:00:00Z", "2026-01-01T10:00:00Z", 1.0, { symbol: "BTCUSDT", direction: "LONG" }),
      makeClosedTrade("l2", "2026-01-01T00:00:00Z", "2026-01-01T10:00:00Z", 1.0, { symbol: "ETHUSDT", direction: "LONG" }),
      // 3rd LONG at same timestamp MUST be rejected despite huge profit!
      makeClosedTrade("l3-huge", "2026-01-01T00:00:00Z", "2026-01-01T10:00:00Z", 50.0, { symbol: "SOLUSDT", direction: "LONG" }),
      makeClosedTrade("s1", "2026-01-01T00:00:00Z", "2026-01-01T10:00:00Z", 0.5, { symbol: "XRPUSDT", direction: "SHORT" }),
      makeClosedTrade("s2", "2026-01-01T00:00:00Z", "2026-01-01T10:00:00Z", 0.5, { symbol: "ADAUSDT", direction: "SHORT" }),
      // Simultaneous exit & entry at 10:00:00Z -> capacity MUST be released!
      makeClosedTrade("next-l", "2026-01-01T10:00:00Z", "2026-01-01T14:00:00Z", 1.2, { symbol: "BNBUSDT", direction: "LONG" }),
      // Duplicate ID must be rejected
      makeClosedTrade("l1", "2026-01-01T00:00:00Z", "2026-01-01T10:00:00Z", 99.0, { symbol: "BTCUSDT", direction: "LONG" })
    ];

    const res = replayChronologicalEquity({ trades, maxConcurrentOpen: 5, maxSameDirection: 2 });
    expect(res.acceptedTradeCount).toBe(5);
    expect(res.exclusionReasons["PORTFOLIO_SAME_DIRECTION_CAP"]).toBe(1);
    expect(res.exclusionReasons["DUPLICATE_TRADE_ID"]).toBe(1);
    expect(res.cumulativeNetR).toBe(4.2); // l3-huge (+50R) and dup (+99R) did NOT enter
  });

  it("bounds nEff <= rawTradeCount and penalizes unequal cluster sizes", () => {
    const baseMs = Date.UTC(2026, 0, 1, 0, 0, 0);
    // 1 huge cluster of 25 correlated losing trades + 9 small clusters of 1 winning trade (total 34 trades, 10 clusters)
    const unequal: ResearchTradeEvidence[] = [
      ...Array.from({ length: 25 }, (_, i) =>
        makeClosedTrade(
          `big-${i}`,
          new Date(baseMs + i * 1000).toISOString(),
          new Date(baseMs + 3_600_000).toISOString(),
          -0.8,
          { symbol: `SYM${i}` }
        )
      ),
      ...Array.from({ length: 9 }, (_, i) => {
        const ms = baseMs + (i + 1) * 12 * 3_600_000;
        return makeClosedTrade(
          `sm-${i}`,
          new Date(ms).toISOString(),
          new Date(ms + 3_600_000).toISOString(),
          1.2,
          { symbol: `SYM${i}` }
        );
      })
    ];

    const stats = computeClusterAdjustedStatistics({
      strategyId: "UNEQUAL-TEST",
      regime: null,
      trades: unequal,
      clusterMethod: "TIME_WINDOW"
    });

    expect(stats.rawTradeCount).toBe(34);
    expect(stats.clusterCount).toBe(10);
    expect(stats.effectiveSampleSize).not.toBeNull();
    expect(stats.effectiveSampleSize!).toBeLessThanOrEqual(stats.rawTradeCount);
    expect(stats.effectiveSampleSize!).toBeLessThanOrEqual(stats.equalSizeNEff!);
    expect(stats.effectiveSampleSizeMethod).toBe("UNEQUAL_CLUSTER_KISH_DEFF");
  });
});
