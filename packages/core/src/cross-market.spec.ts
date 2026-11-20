import { describe, expect, it } from "vitest";
import type { Candle } from "./index.js";
import { analyzePairRelationship, assessAdvisoryExposure, pearsonCorrelation, spearmanCorrelation } from "./cross-market.js";

function makeSeries(prices: number[], stepMs = 3_600_000, startMs = Date.UTC(2026, 0, 1)): Candle[] {
  return prices.map((p, i) => ({
    openTime: startMs + i * stepMs,
    closeTime: startMs + (i + 1) * stepMs - 1,
    open: p,
    high: p + 0.5,
    low: p - 0.5,
    close: p,
    volume: 100,
    complete: true
  }));
}

describe("CrossMarketIntelligence", () => {
  it("computes Pearson and Spearman correlations accurately", () => {
    expect(pearsonCorrelation([1, 2, 3, 4, 5], [2, 4, 6, 8, 10])).toBeCloseTo(1, 4);
    expect(spearmanCorrelation([1, 2, 3, 4, 5], [10, 8, 6, 4, 2])).toBeCloseTo(-1, 4);
  });

  it("analyzes synchronized pair relationships and flags insufficient samples", () => {
    const btc = makeSeries(Array.from({ length: 40 }, (_, i) => 100 * Math.pow(1.005, i) * (1 + 0.01 * Math.sin(i))));
    const eth = makeSeries(Array.from({ length: 40 }, (_, i) => 50 * Math.pow(1.006, i) * (1 + 0.012 * Math.sin(i))));
    const rel = analyzePairRelationship({ symbolA: "BTCUSDT", candlesA: btc, symbolB: "ETHUSDT", candlesB: eth, timeframe: "1h", windowBars: 35 });
    expect(rel.sampleSize).toBe(35);
    expect(rel.pearsonCorrelation!).toBeGreaterThan(0.8);
    expect(rel.spearmanCorrelation!).toBeGreaterThan(0.8);
    expect(["STABLE", "MODERATE_DRIFT", "UNSTABLE"]).toContain(rel.stability);

    const shortRel = analyzePairRelationship({ symbolA: "BTCUSDT", candlesA: btc.slice(0, 5), symbolB: "ETHUSDT", candlesB: eth.slice(0, 5), timeframe: "1h" });
    expect(shortRel.stability).toBe("INSUFFICIENT_SAMPLE");
    expect(shortRel.pearsonCorrelation).toBeNull();
  });

  it("emits hypothetical advisory exposure warnings without claiming user account exposure", () => {
    const warnings = assessAdvisoryExposure([
      { symbol: "BTCUSDT", market: "crypto_perpetual", direction: "LONG", volatilityShock: true },
      { symbol: "ETHUSDT", market: "crypto_perpetual", direction: "LONG", volatilityShock: true },
      { symbol: "SOLUSDT", market: "crypto_perpetual", direction: "LONG" },
      { symbol: "EUR_USD", market: "forex", direction: "LONG" },
      { symbol: "XAU_USD", market: "forex", direction: "LONG" }
    ]);
    expect(warnings.every((w) => w.exposureScope === "HYPOTHETICAL_SIGNAL_EXPOSURE_ONLY" && w.actualUserAccountExposureKnown === false)).toBe(true);
    expect(warnings.some((w) => w.warningType === "CRYPTO_DIRECTIONAL_CLUSTER")).toBe(true);
    expect(warnings.some((w) => w.warningType === "USD_MACRO_CLUSTER")).toBe(true);
    expect(warnings.some((w) => w.warningType === "CROSS_MARKET_VOLATILITY_SHOCK")).toBe(true);
  });
});
