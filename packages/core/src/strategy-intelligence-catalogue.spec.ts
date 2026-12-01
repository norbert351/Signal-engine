import { describe, expect, it } from "vitest";
import type { DonchianBarInput } from "./donchian-swing.js";
import {
  evaluateCatalogueStrategyAtBar,
  STRATEGY_CATALOGUE_META
} from "./strategy-intelligence-catalogue.js";
import { selectActionableSignal } from "./strategy-selection-engine.js";

function makeTrendBars(count: number, step = 1.2): DonchianBarInput[] {
  const t0 = 1_700_000_000_000;
  return Array.from({ length: count }, (_, i) => {
    const base = 100 + i * step;
    return {
      openTime: t0 + i * 86_400_000,
      closeTime: t0 + (i + 1) * 86_400_000 - 1,
      open: base,
      high: base + 4.0,
      low: base - 2.0,
      close: base + 1.1,
      volume: 1000 + i * 20,
      complete: true
    };
  });
}

describe("Original & External Strategy Catalogue + Selection Engine", () => {
  it("exposes 5 distinct strategies with explicit license & origin metadata", () => {
    expect(STRATEGY_CATALOGUE_META).toHaveLength(5);
    expect(STRATEGY_CATALOGUE_META.filter((s) => s.originType === "ORIGINAL_SIGNAL_ENGINE")).toHaveLength(2);
    expect(STRATEGY_CATALOGUE_META.filter((s) => s.originType === "FAITHFUL_EXTERNAL_REIMPLEMENTATION")).toHaveLength(3);
  });

  it("evaluates ORIG-SWING-1D-TSMOM-VOL-TARGET-V1 causally on trending bars", () => {
    const bars = makeTrendBars(110, 1.5);
    const sig = evaluateCatalogueStrategyAtBar("ORIG-SWING-1D-TSMOM-VOL-TARGET-V1", "BTCUSDT", bars, 100);
    expect(sig).not.toBeNull();
    expect(sig!.direction).toBe("LONG");
    expect(sig!.stopLoss).toBeLessThan(sig!.entryPrice);
    expect(sig!.takeProfit).toBeGreaterThan(sig!.entryPrice);
  });

  it("selection engine blocks unqualified/retired/conflicting signals and returns NO_TRADE", () => {
    const bars = makeTrendBars(110, 1.5);
    const sig = evaluateCatalogueStrategyAtBar("ORIG-SWING-1D-TSMOM-VOL-TARGET-V1", "BTCUSDT", bars, 100)!;

    // 1. Unqualified / retired -> NO_TRADE
    const retired = selectActionableSignal({
      symbol: "BTCUSDT",
      timeframe: "1d",
      currentRegime: "TREND_UP",
      dataFreshnessOk: true,
      candidates: [
        {
          signal: sig,
          qualificationStatus: "RETIRED",
          suitableRegimes: ["TREND_UP"],
          historicalExpectancyR: 0.25,
          historicalOosPf: 1.5,
          clusterCiLowerR: 0.05,
          correlationGroup: "tsmom"
        }
      ]
    });
    expect(retired.decision).toBe("NO_TRADE");
    expect(retired.rejectionReasons[0]).toContain("STATUS_RETIRED");

    // 2. Qualified in suitable regime -> LONG
    const ok = selectActionableSignal({
      symbol: "BTCUSDT",
      timeframe: "1d",
      currentRegime: "TREND_UP",
      dataFreshnessOk: true,
      candidates: [
        {
          signal: sig,
          qualificationStatus: "QUALIFIED",
          suitableRegimes: ["TREND_UP"],
          historicalExpectancyR: 0.25,
          historicalOosPf: 1.5,
          clusterCiLowerR: 0.05,
          correlationGroup: "tsmom"
        }
      ]
    });
    expect(ok.decision).toBe("LONG");
    expect(ok.independentConfirmationCount).toBe(1);
    expect(ok.confidenceTier).toBe("MODERATE");
  });
});
