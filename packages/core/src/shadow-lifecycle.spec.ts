import { describe, expect, it } from "vitest";
import type { Candle } from "./index.js";
import { evaluateShadowLifecycle } from "./shadow-tracker.js";
import { buildShadowPeriodReport, computeShadowPerformance, reconcileShadowEvaluations } from "./shadow-accounting.js";

function bar(openTime: number, open: number, high: number, low: number, close: number, stepMs = 3_600_000): Candle {
  return { openTime, closeTime: openTime + stepMs - 1, open, high, low, close, volume: 100, complete: true };
}

describe("Shadow Lifecycle, Ambiguous Intrabar & Performance Accounting", () => {
  const t0 = Date.UTC(2026, 0, 1, 0, 0, 0);
  const step = 3_600_000;

  it("classifies simultaneous SL+TP touch as AMBIGUOUS_INTRABAR when no LTF bars exist", () => {
    const res = evaluateShadowLifecycle({
      direction: "LONG",
      entry: 100,
      stopLoss: 98,
      targets: [104, 106],
      evaluatedAt: t0,
      expiresAt: t0 + 10 * step,
      subsequentCandles: [bar(t0 + 1, 100, 105, 97.5, 101)]
    });
    expect(res.status).toBe("AMBIGUOUS_INTRABAR");
    expect(res.ambiguous).toBe(true);
    expect(res.resolved).toBe(false);
    expect(res.netReturnPct).toBeNull();
  });

  it("resolves ambiguous 1h bar deterministically when complete LTF candles show TP1 first", () => {
    const b1Open = t0 + 1;
    const res = evaluateShadowLifecycle({
      direction: "SHORT",
      entry: 100,
      stopLoss: 102,
      targets: [96],
      evaluatedAt: t0,
      expiresAt: t0 + 10 * step,
      subsequentCandles: [bar(b1Open, 100, 102.5, 95.5, 99, step)],
      lowerTimeframeCandles: [
        bar(b1Open, 100, 100.5, 95.5, 96, 900_000),
        bar(b1Open + 900_000, 96, 102.5, 96, 101, 900_000)
      ]
    });
    expect(res.status).toBe("TARGET_1_HIT");
    expect(res.ambiguous).toBe(false);
    expect(res.resolved).toBe(true);
  });

  it("applies realistic gap-through-stop and gap-through-target pricing at bar open", () => {
    const gapStop = evaluateShadowLifecycle({
      direction: "LONG",
      entry: 100,
      stopLoss: 98,
      targets: [104],
      evaluatedAt: t0,
      expiresAt: t0 + 10 * step,
      subsequentCandles: [bar(t0 + 1, 95, 96, 94.5, 95.5)]
    });
    expect(gapStop.status).toBe("STOP_LOSS_HIT");
    expect(gapStop.exitPrice).toBe(95);

    const gapTp = evaluateShadowLifecycle({
      direction: "SHORT",
      entry: 100,
      stopLoss: 102,
      targets: [96],
      evaluatedAt: t0,
      expiresAt: t0 + 10 * step,
      subsequentCandles: [bar(t0 + 1, 93, 94, 92.5, 93.5)]
    });
    expect(gapTp.status).toBe("TARGET_1_HIT");
    expect(gapTp.exitPrice).toBe(93);
  });

  it("handles pre-entry invalidation, expiry, duplicate bars, and TP1->SL partial realization", () => {
    const preInv = evaluateShadowLifecycle({
      direction: "LONG",
      entry: 99,
      stopLoss: 97,
      targets: [104],
      invalidationPrice: 99.5,
      requireEntryTouch: true,
      evaluatedAt: t0,
      expiresAt: t0 + 10 * step,
      subsequentCandles: [bar(t0 + 1, 100, 100.5, 99.2, 99.2)]
    });
    expect(preInv.status).toBe("INVALIDATED");
    expect(preInv.grossReturnPct).toBe(0);

    const partial = evaluateShadowLifecycle({
      direction: "LONG",
      entry: 100,
      stopLoss: 98,
      targets: [104, 106],
      evaluatedAt: t0,
      expiresAt: t0 + 10 * step,
      subsequentCandles: [
        bar(t0 + 1, 100, 104.2, 99.5, 103.5),
        bar(t0 + 1, 100, 104.2, 99.5, 103.5), // duplicate bar ignored
        bar(t0 + 1 + step, 103.5, 103.8, 97.5, 98)
      ]
    });
    expect(partial.status).toBe("TARGET_1_HIT");
    expect(partial.resolved).toBe(true);
    // 50% at +4%, 50% at -2% => +1.0% gross - 0.1% cost = +0.9%
    expect(partial.grossReturnPct).toBeCloseTo(1.0, 2);
    expect(partial.netReturnPct).toBeCloseTo(0.9, 2);

    const rec = reconcileShadowEvaluations([
      { id: "e1", lifecycleState: partial.lifecycleState, resolved: partial.resolved, ambiguous: partial.ambiguous, transitions: partial.transitions }
    ]);
    expect(rec.valid).toBe(true);
  });

  it("computes shadow performance excluding open and ambiguous signals and builds daily report", () => {
    const win = evaluateShadowLifecycle({
      direction: "LONG",
      entry: 100,
      stopLoss: 98,
      targets: [104],
      evaluatedAt: t0,
      expiresAt: t0 + 10 * step,
      subsequentCandles: [bar(t0 + 1, 100, 104.5, 99, 104)]
    });
    const amb = evaluateShadowLifecycle({
      direction: "LONG",
      entry: 100,
      stopLoss: 98,
      targets: [104],
      evaluatedAt: t0,
      expiresAt: t0 + 10 * step,
      subsequentCandles: [bar(t0 + 1, 100, 105, 97, 101)]
    });
    const open = evaluateShadowLifecycle({
      direction: "LONG",
      entry: 100,
      stopLoss: 98,
      targets: [104],
      evaluatedAt: t0,
      expiresAt: t0 + 10 * step,
      subsequentCandles: [bar(t0 + 1, 100, 101, 99, 100.5)]
    });

    const items = [
      { id: "1", symbol: "BTCUSDT", timeframe: "1h", strategyKey: "s1", direction: "LONG" as const, regime: "TRENDING_BULLISH", dataQualityState: "HEALTHY", eligible: false, evaluatedAt: t0, outcome: win },
      { id: "2", symbol: "ETHUSDT", timeframe: "1h", strategyKey: "s1", direction: "LONG" as const, regime: "RANGING", dataQualityState: "HEALTHY", eligible: false, evaluatedAt: t0 + 1000, outcome: amb },
      { id: "3", symbol: "SOLUSDT", timeframe: "1h", strategyKey: "s1", direction: "LONG" as const, regime: "RANGING", dataQualityState: "HEALTHY", eligible: false, evaluatedAt: t0 + 2000, outcome: open }
    ];
    const perf = computeShadowPerformance(items);
    expect(perf.completedOutcomes).toBe(1);
    expect(perf.openOutcomes).toBe(1);
    expect(perf.ambiguousOutcomes).toBe(1);
    expect(perf.winRatePct).toBe(100);
    expect(perf.smallSampleWarning).toBe(true);

    const report = buildShadowPeriodReport({
      reportType: "daily",
      periodStartIso: new Date(t0).toISOString(),
      periodEndIso: new Date(t0 + 86_400_000).toISOString(),
      items,
      instrumentsEvaluated: 19,
      instrumentsSkipped: 5,
      staleInstruments: ["EUR_USD"],
      rejectionReasons: { strategy_disabled: 3 }
    });
    expect(report.shadowOutcomes.completed).toBe(1);
    expect(report.researchWarnings.length).toBeGreaterThan(0);
  });
});
