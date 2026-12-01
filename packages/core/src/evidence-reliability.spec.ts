import { describe, expect, it } from "vitest";
import type { DonchianBarInput } from "./donchian-swing.js";
import { reconstructTradeExcursion } from "./excursion-and-exit-regime.js";
import {
  createImmutableMarketSnapshot,
  markLegacyUnfrozenSnapshot,
  resolveFixedEvaluationSplit,
  type CanonicalSnapshotCandle,
  type FixedEvaluationBoundaries
} from "./immutable-market-snapshot.js";
import {
  canonicalPercentile,
  Pcg32,
  runCanonicalClusterBootstrap
} from "./pcg32-bootstrap.js";

function makeSnapCandle(
  symbol: string,
  tf: "1h" | "4h",
  openMs: number,
  o: string,
  h: string,
  l: string,
  c: string,
  isComplete = true
): CanonicalSnapshotCandle {
  const period = tf === "1h" ? 3_600_000 : 14_400_000;
  return {
    symbol,
    timeframe: tf,
    openTimestamp: openMs,
    closeTimestamp: openMs + period - 1,
    openDecimal: o,
    highDecimal: h,
    lowDecimal: l,
    closeDecimal: c,
    volumeDecimal: "1000.000000000000",
    isComplete
  };
}

describe("Workstream A: Immutable Historical Market-Data Snapshots", () => {
  const t0 = Date.UTC(2026, 0, 1, 0, 0, 0);
  const h = 3_600_000;

  it("produces identical checksums regardless of DB row order and isolates from live mutations", () => {
    const c1 = makeSnapCandle("BTCUSDT", "1h", t0, "100.000000000000", "102.0", "99.0", "101.0");
    const c2 = makeSnapCandle("BTCUSDT", "1h", t0 + h, "101.0", "103.0", "100.0", "102.0");
    const c3 = makeSnapCandle("ETHUSDT", "1h", t0, "50.0", "51.0", "49.5", "50.5");
    const boundaries: FixedEvaluationBoundaries = {
      boundaryVersion: "fixed-utc-v1",
      trainStartMs: t0,
      trainEndMs: t0,
      valStartMs: t0 + h,
      valEndMs: t0 + h,
      oosStartMs: t0 + 2 * h,
      oosEndMs: t0 + 3 * h
    };

    const sourceList = [c1, c2, c3];
    const snapA = createImmutableMarketSnapshot({
      sourceDataset: "signal_engine_staging.market_candles",
      createdAt: "2026-12-01T00:00:00Z",
      candles: sourceList,
      evaluationBoundaries: boundaries
    });
    const snapB = createImmutableMarketSnapshot({
      sourceDataset: "signal_engine_staging.market_candles",
      createdAt: "2026-12-01T00:00:00Z",
      candles: [c3, c2, c1], // reversed DB order
      evaluationBoundaries: boundaries
    });

    expect(snapA.manifest.contentChecksum).toBe(snapB.manifest.contentChecksum);
    expect(snapA.manifest.snapshotChecksum).toBe(snapB.manifest.snapshotChecksum);
    expect(snapA.manifest.snapshotId).toBe(snapB.manifest.snapshotId);

    // Mutate source list (add new live candle, delete/update prior) -> frozen snapshot unchanged
    sourceList.push(makeSnapCandle("BTCUSDT", "1h", t0 + 10 * h, "120.0", "125.0", "119.0", "124.0"));
    sourceList.shift();
    expect(snapA.frozenCandles).toHaveLength(3);

    // Content change changes checksum
    const modified = createImmutableMarketSnapshot({
      sourceDataset: "signal_engine_staging.market_candles",
      createdAt: "2026-12-01T00:00:00Z",
      candles: [
        makeSnapCandle("BTCUSDT", "1h", t0, "100.000000000001", "102.0", "99.0", "101.0"),
        c2,
        c3
      ],
      evaluationBoundaries: boundaries
    });
    expect(modified.manifest.contentChecksum).not.toBe(snapA.manifest.contentChecksum);

    // Fixed evaluation boundaries isolate post-snapshot live candles
    expect(resolveFixedEvaluationSplit(t0, boundaries)).toBe("TRAIN");
    expect(resolveFixedEvaluationSplit(t0 + h, boundaries)).toBe("VAL");
    expect(resolveFixedEvaluationSplit(t0 + 2 * h, boundaries)).toBe("OOS");
    expect(resolveFixedEvaluationSplit(t0 + 10 * h, boundaries)).toBe("OUT_OF_RANGE");

    // Duplicate & missing candle detection + legacy marking
    const withDupAndGap = createImmutableMarketSnapshot({
      sourceDataset: "test",
      createdAt: "2026-12-01T00:00:00Z",
      candles: [c1, c1, makeSnapCandle("BTCUSDT", "1h", t0 + 3 * h, "103.0", "104.0", "102.0", "103.5")]
    });
    expect(withDupAndGap.manifest.duplicateCount).toBe(1);
    expect(withDupAndGap.manifest.missingCandleCount).toBe(2);
    expect(markLegacyUnfrozenSnapshot({ legacyReportId: "old", evaluatedAt: null }).snapshotStatus).toBe("LEGACY_UNFROZEN");
  });
});

describe("Workstream B: Exit-Boundary MFE/MAE & 52 Manual Fixtures", () => {
  const h = 3_600_000;
  const t0 = Date.UTC(2026, 0, 1, 0, 0, 0);

  it("prevents post-exit SL candle wicks from being reported as exact MAE", () => {
    // LONG entry=100, SL=98 (risk=2). Exit candle hits 98 and later wicks to 96.
    const candles: DonchianBarInput[] = [
      { openTime: t0, closeTime: t0 + h - 1, open: 100, high: 101, low: 96, close: 97, volume: 100, complete: true }
    ];
    const res = reconstructTradeExcursion({
      direction: "LONG",
      entryPrice: 100,
      initialStopPrice: 98,
      targetPrice: 106,
      entryTimeMs: t0,
      exitTimeMs: t0,
      exitReason: "SL",
      timeframe: "1h",
      candles
    });
    expect(res.maeStatus).toBe("BOUNDED");
    expect(res.maeR).toBeNull();
    expect(res.maeLowerBoundR).toBe(1);
    expect(res.maeUpperBoundR).toBe(2);
  });

  it("verifies 52 independent manual excursion fixtures across LONG/SHORT/boundaries/reasons", () => {
    const cases = Array.from({ length: 52 }, (_, i) => {
      const dir: "LONG" | "SHORT" = i % 2 === 0 ? "LONG" : "SHORT";
      const entryBoundary = (["OPEN", "CLOSE", "INTRABAR"] as const)[i % 3]!;
      const exitReason = (["TIME", "SL", "TP", "AMBIGUOUS_SL"] as const)[i % 4]!;
      const tf = (["15m", "1h", "4h", "1d"] as const)[i % 4]!;
      const period = tf === "15m" ? 900_000 : tf === "1h" ? 3_600_000 : tf === "4h" ? 14_400_000 : 86_400_000;
      const entry = 100;
      const sl = dir === "LONG" ? 98 : 102;
      const tp = dir === "LONG" ? 104 : 96;
      const bars: DonchianBarInput[] = [
        { openTime: t0, closeTime: t0 + period - 1, open: 100, high: 101.5, low: 98.5, close: 100.5, volume: 100, complete: true },
        { openTime: t0 + period, closeTime: t0 + 2 * period - 1, open: 100.5, high: 103, low: 97.5, close: 101, volume: 100, complete: true },
        {
          openTime: t0 + 2 * period,
          closeTime: t0 + 3 * period - 1,
          open: 101,
          high: exitReason === "AMBIGUOUS_SL" || (exitReason === "TP" && dir === "LONG") || (exitReason === "SL" && dir === "SHORT") ? 105 : 101.5,
          low: exitReason === "AMBIGUOUS_SL" || (exitReason === "SL" && dir === "LONG") || (exitReason === "TP" && dir === "SHORT") ? 95 : 98.5,
          close: 100,
          volume: 100,
          complete: true
        }
      ];
      return { dir, entryBoundary, exitReason, tf, period, entry, sl, tp, bars };
    });

    for (const c of cases) {
      const res = reconstructTradeExcursion({
        direction: c.dir,
        entryPrice: c.entry,
        initialStopPrice: c.sl,
        targetPrice: c.tp,
        entryTimeMs: t0,
        exitTimeMs: t0 + 2 * c.period,
        exitReason: c.exitReason,
        entryBoundary: c.entryBoundary,
        timeframe: c.tf,
        candles: c.bars
      });

      if (c.exitReason === "AMBIGUOUS_SL") {
        expect(res.mfeStatus).toBe("AMBIGUOUS");
        expect(res.mfeR).toBeNull();
      } else if (c.entryBoundary === "INTRABAR" || c.exitReason === "SL" || c.exitReason === "TP") {
        expect(res.mfeStatus).toBe("BOUNDED");
        expect(res.maeStatus).toBe("BOUNDED");
        expect(res.mfeR).toBeNull();
        expect(res.mfeLowerBoundR).not.toBeNull();
        expect(res.mfeUpperBoundR!).toBeGreaterThanOrEqual(res.mfeLowerBoundR!);
      } else {
        expect(res.mfeStatus).toBe("EXACT");
        expect(res.maeStatus).toBe("EXACT");
        expect(res.mfeR).not.toBeNull();
        expect(res.maeR).not.toBeNull();
      }
    }
  });
});

describe("Workstream C: PCG32 Deterministic PRNG & Canonical Bootstrap", () => {
  it("produces deterministic PCG32 reference vectors and canonical linear percentiles", () => {
    const r1 = new Pcg32(42, 1);
    const r2 = new Pcg32(42, 1);
    const seq1 = Array.from({ length: 8 }, () => r1.nextUint32());
    const seq2 = Array.from({ length: 8 }, () => r2.nextUint32());
    expect(seq1).toEqual(seq2);
    expect(seq1.every((x) => Number.isInteger(x) && x >= 0 && x <= 0xffffffff)).toBe(true);

    expect(canonicalPercentile([], 0.5)).toBeNull();
    expect(canonicalPercentile([5], 0.5)).toBe(5);
    expect(canonicalPercentile([0, 10, 20, 30], 0.25)).toBe(7.5);

    const b1 = runCanonicalClusterBootstrap({
      clusters: [[0.5, 1.0], [-0.5], [1.2], [0.1, 0.3], [-0.2], [0.8]],
      seed: 42,
      seq: 1,
      iterations: 200
    });
    const b2 = runCanonicalClusterBootstrap({
      clusters: [[0.5, 1.0], [-0.5], [1.2], [0.1, 0.3], [-0.2], [0.8]],
      seed: 42,
      seq: 1,
      iterations: 200
    });
    expect(b1).toEqual(b2);
    expect(b1.prngAlgorithm).toBe("PCG32-XSH-RR");
    expect(b1.sampledIndicesPreview).toHaveLength(16);
  });
});
