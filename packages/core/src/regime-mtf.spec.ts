import { describe, expect, it } from "vitest";
import type { Candle } from "./index.js";
import { detectMarketRegime } from "./market-regime.js";
import { analyzeMultiTimeframe } from "./multi-timeframe.js";

function makeTrendCandles(count: number, stepMs: number, startPrice: number, drift: number, startMs = Date.UTC(2026, 0, 1)): Candle[] {
  return Array.from({ length: count }, (_, i) => {
    const close = startPrice + i * drift;
    const open = close - drift * 0.6;
    return {
      openTime: startMs + i * stepMs,
      closeTime: startMs + (i + 1) * stepMs - 1,
      open,
      high: Math.max(open, close) + 0.5,
      low: Math.min(open, close) - 0.5,
      close,
      volume: 100 + (i % 5) * 10,
      complete: true
    };
  });
}

function makeRangeCandles(count: number, stepMs: number, basePrice = 100, startMs = Date.UTC(2026, 0, 1)): Candle[] {
  return Array.from({ length: count }, (_, i) => {
    const mid = basePrice + Math.sin(i / 2) * 0.8;
    return {
      openTime: startMs + i * stepMs,
      closeTime: startMs + (i + 1) * stepMs - 1,
      open: mid - 0.2,
      high: mid + 0.4,
      low: mid - 0.4,
      close: mid + 0.2,
      volume: 100,
      complete: true
    };
  });
}

describe("MarketRegime & MultiTimeframe Intelligence", () => {
  it("classifies bullish trend, bearish trend, ranging, and uncertain states deterministically", () => {
    const bull = detectMarketRegime(makeTrendCandles(80, 3_600_000, 100, 0.8));
    expect(bull.regime).toBe("TRENDING_BULLISH");
    expect(bull.directionalBias).toBe("BULLISH");
    expect(bull.calibrationNote).toBe("uncalibrated_deterministic_score");

    const bear = detectMarketRegime(makeTrendCandles(80, 3_600_000, 200, -0.8));
    expect(bear.regime).toBe("TRENDING_BEARISH");
    expect(bear.directionalBias).toBe("BEARISH");

    const range = detectMarketRegime(makeRangeCandles(80, 3_600_000, 100));
    expect(["RANGING", "CONSOLIDATING", "VOLATILITY_CONTRACTION"]).toContain(range.regime);

    const stale = detectMarketRegime(makeTrendCandles(80, 3_600_000, 100, 0.8), { dataQualityState: "STALE" });
    expect(stale.regime).toBe("UNCERTAIN");
    expect(stale.evidenceStrength).toBe(0);
  });

  it("synchronizes multi-timeframe candles strictly at snapshotTimestamp and surfaces conflicts", () => {
    const startMs = Date.UTC(2026, 0, 1);
    const snapshotMs = startMs + 90 * 86_400_000;
    const d1 = makeTrendCandles(100, 86_400_000, 100, 1.0, startMs); // includes 10 future bars after snapshotMs
    const h4 = makeTrendCandles(100, 14_400_000, 100, 0.4, snapshotMs - 100 * 14_400_000);
    const h1 = makeTrendCandles(100, 3_600_000, 100, 0.2, snapshotMs - 100 * 3_600_000);
    const m15 = makeTrendCandles(100, 900_000, 200, -0.3, snapshotMs - 100 * 900_000); // countertrend

    const mtf = analyzeMultiTimeframe({
      symbol: "BTCUSDT",
      snapshotTimestamp: snapshotMs,
      candlesByTimeframe: { "1d": d1, "4h": h4, "1h": h1, "15m": m15 }
    });

    expect(mtf.candleTimestamps["1d"]!).toBeLessThanOrEqual(snapshotMs);
    expect(mtf.higherTimeframeBias).toBe("BULLISH");
    expect(mtf.lowerTimeframeConfirmation).toBe("DIVERGING");
    expect(mtf.structuralAlignment).toBe("COUNTERTREND_MOVEMENT");
    expect(mtf.conflictingEvidence.some((c) => c.includes("15m"))).toBe(true);
  });
});
