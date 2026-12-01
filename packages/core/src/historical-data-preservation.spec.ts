import { describe, expect, it } from "vitest";
import type { DonchianBarInput } from "./donchian-swing.js";
import {
  prioritizeBoundedTradesFor1m,
  reconstructExcursionWith1mCandles,
  runBootstrapStressSuite
} from "./historical-archive.js";
import { runCanonicalClusterBootstrap } from "./pcg32-bootstrap.js";

describe("Historical Data Preservation, Selective 1m Reconstruction & Bootstrap Stress", () => {
  const t0 = Date.UTC(2026, 0, 1, 0, 0, 0);
  const h = 3_600_000;
  const m = 60_000;

  it("prioritizes bounded trades deterministically within strict batch and 1m candle budgets", () => {
    const res = prioritizeBoundedTradesFor1m(
      [
        {
          tradeId: "low-w",
          strategyId: "S1",
          symbol: "BTCUSDT",
          timeframe: "1h",
          entryMs: t0,
          exitMs: t0 + h,
          exitReason: "SL",
          mfeStatus: "BOUNDED",
          maeStatus: "BOUNDED",
          mfeLowerBoundR: 0.1,
          mfeUpperBoundR: 0.2,
          maeLowerBoundR: 1.0,
          maeUpperBoundR: 1.05
        },
        {
          tradeId: "high-w",
          strategyId: "S1",
          symbol: "ETHUSDT",
          timeframe: "1h",
          entryMs: t0,
          exitMs: t0 + 2 * h,
          exitReason: "SL",
          mfeStatus: "BOUNDED",
          maeStatus: "BOUNDED",
          mfeLowerBoundR: 0.0,
          mfeUpperBoundR: 1.4,
          maeLowerBoundR: 1.0,
          maeUpperBoundR: 2.2
        }
      ],
      1,
      10_000
    );

    expect(res.totalBounded).toBe(2);
    expect(res.selectedTrades).toHaveLength(1);
    expect(res.selectedTrades[0]!.tradeId).toBe("high-w");
    expect(res.selectedTrades[0]!.priorityTier).toBe("HIGH_RECONSTRUCTION_VALUE");
    expect(res.selectedTrades[0]!.uncertaintyWidthR).toBe(2.6);
  });

  it("resolves BOUNDED SL exit candle wick to EXACT_VIA_1M when consistent 1m bars exist, and rejects inconsistent 1m bars", () => {
    // LONG entry=100, SL=98 (risk=2), TP=106. Exit 1h candle has high=101, low=96 (wick to 96 AFTER SL=98 was hit).
    const parent: DonchianBarInput[] = [
      { openTime: t0, closeTime: t0 + h - 1, open: 100, high: 101, low: 96, close: 97, volume: 100, complete: true }
    ];
    // 1m sequence: min 0 goes 100->101->99.5, min 1 hits SL 98 (low=97.9), min 2 drops to 96 (post-exit!)
    const oneMin: DonchianBarInput[] = [
      { openTime: t0, closeTime: t0 + m - 1, open: 100, high: 101, low: 99.5, close: 99.8, volume: 10, complete: true },
      { openTime: t0 + m, closeTime: t0 + 2 * m - 1, open: 99.8, high: 99.9, low: 97.9, close: 98.0, volume: 10, complete: true },
      { openTime: t0 + 2 * m, closeTime: t0 + 3 * m - 1, open: 98.0, high: 98.2, low: 96.0, close: 97.0, volume: 10, complete: true }
    ];

    const resolved = reconstructExcursionWith1mCandles({
      direction: "LONG",
      entryPrice: 100,
      initialStopPrice: 98,
      targetPrice: 106,
      entryTimeMs: t0,
      exitTimeMs: t0,
      exitReason: "SL",
      timeframe: "1h",
      parentCandles: parent,
      oneMinCandles: oneMin
    });

    expect(resolved.excursionV3Status).toBe("EXACT_VIA_1M");
    expect(resolved.mfeStatus).toBe("EXACT");
    expect(resolved.maeStatus).toBe("EXACT");
    expect(resolved.mfeR).toBe(0.5); // 101 - 100 = 1 / 2
    expect(resolved.maeR).toBe(1.0); // stopped at 98, post-exit 96 excluded!

    // Inconsistent 1m bar (exceeds parent high=101) -> PARENT_FALLBACK
    const bad1m: DonchianBarInput[] = [
      { openTime: t0, closeTime: t0 + m - 1, open: 100, high: 120, low: 99, close: 100, volume: 10, complete: true }
    ];
    const fallback = reconstructExcursionWith1mCandles({
      direction: "LONG",
      entryPrice: 100,
      initialStopPrice: 98,
      targetPrice: 106,
      entryTimeMs: t0,
      exitTimeMs: t0,
      exitReason: "SL",
      timeframe: "1h",
      parentCandles: parent,
      oneMinCandles: bad1m
    });
    expect(fallback.excursionV3Status).toBe("PARENT_FALLBACK");
    expect(fallback.maeStatus).toBe("BOUNDED");
  });

  it("runs PCG32 bootstrap stress suite across seeds, degenerate/unequal datasets, and 46k-scale observations", () => {
    const suite = runBootstrapStressSuite();
    expect(suite.datasetCount).toBe(5);
    expect(suite.seedsTested).toEqual([1, 42, 1337, 999999]);
    // Degenerate all-equal values must produce tight 0.5..0.5 bounds across all seeds
    const degen = suite.results.filter((r) => r.dataset === "degenerate_all_equal");
    for (const d of degen) {
      expect(d.lowerBound).toBe(0.5);
      expect(d.upperBound).toBe(0.5);
    }

    // 46,023-trade scale stress test grouped into 1,500 clusters
    const clusters = Array.from({ length: 1500 }, (_, i) =>
      Array.from({ length: i < 23 ? 31 : 30 }, (__, j) => ((i + j) % 3 === 0 ? -0.5 : 0.4))
    );
    const stress = runCanonicalClusterBootstrap({ clusters, seed: 42, seq: 1, iterations: 200 });
    expect(stress.clusterCount).toBe(1500);
    expect(stress.mean).not.toBeNull();
  });

  it("marks resolving-1m-bar opposite wick exceeding pre-resolution extreme as BOUNDED and respects timeframe-aware 1m budget", () => {
    const t0 = 1_700_000_000_000;
    const m = 60_000;
    const parent: DonchianBarInput[] = [
      { openTime: t0, closeTime: t0 + 3_600_000 - 1, open: 100, high: 105, low: 98.5, close: 104, volume: 100, complete: true }
    ];
    const oneMin: DonchianBarInput[] = [
      { openTime: t0, closeTime: t0 + m - 1, open: 100, high: 101, low: 99.5, close: 100.5, volume: 10, complete: true },
      // Resolving 1m bar hits TP (104.5 >= 104) AND drops below pre_lo (98.5 < 99.5) without hitting SL (98)
      { openTime: t0 + m, closeTime: t0 + 2 * m - 1, open: 100.5, high: 104.5, low: 98.5, close: 104, volume: 10, complete: true }
    ];
    const res = reconstructExcursionWith1mCandles({
      direction: "LONG",
      entryPrice: 100,
      initialStopPrice: 98,
      targetPrice: 104,
      entryTimeMs: t0,
      exitTimeMs: t0,
      exitReason: "TP",
      timeframe: "1h",
      parentCandles: parent,
      oneMinCandles: oneMin
    });
    expect(res.excursionV3Status).toBe("BOUNDED_1M_AMBIGUOUS");
    expect(res.mfeStatus).toBe("EXACT");
    expect(res.maeStatus).toBe("BOUNDED");
    expect(res.maeLowerBoundR).toBe(0.25);
    expect(res.maeUpperBoundR).toBe(0.75);

    // 4h trade estimates +240 exit-candle 1m bars, not +60
    const prio = prioritizeBoundedTradesFor1m(
      [
        {
          tradeId: "t-4h",
          strategyId: "S1",
          symbol: "BTCUSDT",
          timeframe: "4h",
          entryMs: t0,
          exitMs: t0,
          exitReason: "TP",
          mfeStatus: "BOUNDED",
          maeStatus: "BOUNDED",
          mfeLowerBoundR: 1,
          mfeUpperBoundR: 2,
          maeLowerBoundR: 0,
          maeUpperBoundR: 0
        }
      ],
      500,
      200
    );
    expect(prio.selectedTrades).toHaveLength(0);
    expect(prio.skippedOverBudget).toBe(1);
  });
});
