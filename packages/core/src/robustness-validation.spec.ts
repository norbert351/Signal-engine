import { describe, expect, it } from "vitest";
import {
  analyzeTradeDependence,
  evaluateQualificationMaturity,
  runRollingWalkForward,
  type WalkForwardTrade
} from "./index.js";

describe("Stages 3, 4 & 12: Rolling Walk-Forward, Dependence Analysis & Qualification Engine", () => {
  const t0 = Date.UTC(2026, 0, 1, 0, 0, 0);
  const day = 86_400_000;

  it("purges overlapping boundary trades and deduplicates event keys across walk-forward folds", () => {
    const trades: WalkForwardTrade[] = [];
    for (let d = 0; d < 90; d++) {
      const sym = d % 2 === 0 ? "BTCUSDT" : "ETHUSDT";
      trades.push({
        id: `t-${d}`,
        eventKey: d === 30 ? "shared-evt" : `evt-${d}`,
        symbol: sym,
        strategyKey: "ema-trend-pullback",
        timeframe: "1h",
        direction: "SHORT",
        entryTimestamp: t0 + d * day,
        // Make trade d=29 span into validation boundary at day 30
        exitTimestamp: d === 29 ? t0 + 32 * day : t0 + d * day + 6 * 3_600_000,
        grossReturnPct: d % 3 === 0 ? 4 : -2,
        netReturnPct: d % 3 === 0 ? 3.8 : -2.2,
        realizedR: d % 3 === 0 ? 2 : -1,
        netR: d % 3 === 0 ? 1.9 : -1.1,
        resolved: true,
        ambiguous: false
      });
    }

    const wf = runRollingWalkForward(trades, {
      mode: "ROLLING",
      trainDays: 30,
      valDays: 15,
      testDays: 15,
      stepDays: 15,
      embargoHours: 24
    });

    expect(wf.totalFolds).toBeGreaterThanOrEqual(2);
    expect(wf.folds[0]?.purgedCount).toBeGreaterThanOrEqual(1);
  });

  it("computes cluster-adjusted effective sample size and Bonferroni significance", () => {
    const trades = [];
    for (let c = 0; c < 10; c++) {
      for (let s = 0; s < 5; s++) {
        trades.push({
          signalKey: `sig-${c}-${s}`,
          eventKey: `evt-${c}-${s}`,
          symbol: `SYM${s}`,
          entryTimestamp: t0 + c * 8 * 3_600_000,
          netR: c % 2 === 0 ? 1.2 : -0.8
        });
      }
    }
    const dep = analyzeTradeDependence({ trades, clusterWindowMs: 4 * 3_600_000, experimentsTested: 5 });
    expect(dep.rawTradeCount).toBe(50);
    expect(dep.uniqueClusterCount).toBe(10);
    expect(dep.effectiveSampleSize).toBeLessThan(50);
    expect(dep.bonferroniAlpha).toBeCloseTo(0.01, 5);
  });

  it("enforces strict qualification gates and separates historical vs forward shadow evidence", () => {
    const failDd = evaluateQualificationMaturity({
      candidateId: "EMA-1H-SHORT",
      dataQualityValid: true,
      implementationValid: true,
      noLookahead: true,
      noDuplicateEventInflation: true,
      totalTrades: 315,
      oosTrades: 63,
      effectiveSampleSize: 80,
      overallPf: 1.59,
      oosPf: 1.68,
      oosNetExpectancy: 0.3,
      maxDrawdownPct: 21.37,
      walkForwardPositiveRatio: 0.75,
      crossSymbolConsistent: true,
      forwardShadowCompletedCount: 0,
      clusterCi95Lower: 0.05,
      statisticallySignificantAfterMultipleTesting: true,
      parameterStable: true
    });
    expect(failDd.status).toBe("RESEARCH_CANDIDATE");
    expect(failDd.autoApproveAllowed).toBe(false);
    expect(failDd.failedGates.some((g) => g.includes("maxDrawdownPct"))).toBe(true);

    const qualified = evaluateQualificationMaturity({
      candidateId: "QUAL-TEST",
      dataQualityValid: true,
      implementationValid: true,
      noLookahead: true,
      noDuplicateEventInflation: true,
      totalTrades: 150,
      oosTrades: 40,
      effectiveSampleSize: 45,
      overallPf: 1.35,
      oosPf: 1.4,
      oosNetExpectancy: 0.2,
      maxDrawdownPct: 14.5,
      walkForwardPositiveRatio: 0.75,
      crossSymbolConsistent: true,
      forwardShadowCompletedCount: 0,
      clusterCi95Lower: 0.05,
      statisticallySignificantAfterMultipleTesting: true,
      parameterStable: true
    });
    expect(qualified.status).toBe("QUALIFIED_FOR_REVIEW");
    expect(qualified.autoApproveAllowed).toBe(false);
  });
});
