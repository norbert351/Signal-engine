import { describe, expect, it } from "vitest";
import { analyzeRegimeSeriesStability, detectMarketRegimeV2, type Candle } from "./index.js";

function makeSeries(count: number, startPrice: number, step: number, startTime = Date.UTC(2026, 0, 1)): Candle[] {
  const out: Candle[] = [];
  let px = startPrice;
  for (let i = 0; i < count; i++) {
    const open = px;
    const close = px + step;
    const high = Math.max(open, close) + Math.abs(step) * 0.4 + 0.5;
    const low = Math.min(open, close) - Math.abs(step) * 0.4 - 0.5;
    const openTime = startTime + i * 3_600_000;
    out.push({ openTime, closeTime: openTime + 3_599_999, open, high, low, close, volume: 1000, complete: true });
    px = close;
  }
  return out;
}

describe("Stage 2: Market Regime Engine v2 & Stability", () => {
  it("enforces causal evaluationTimestamp and rejects future or incomplete candles", () => {
    const bars = makeSeries(80, 100, 0.5);
    const evalTs = bars[69]!.closeTime;
    const futureBar = { ...bars[79]!, open: 999, high: 1000, low: 998, close: 999 };
    const incompleteBar = { ...bars[68]!, complete: false };

    const snap = detectMarketRegimeV2({
      instrument: "BTCUSDT",
      timeframe: "1h",
      candles: [...bars.slice(0, 68), incompleteBar, bars[69]!, ...bars.slice(70, 79), futureBar],
      evaluationTimestamp: evalTs
    });

    expect(snap.inputCandleTimestamps.lastCloseTime).toBe(evalTs);
    expect(snap.missingDataWarnings.some((w) => w.includes("future"))).toBe(true);
    expect(snap.missingDataWarnings.some((w) => w.includes("incomplete"))).toBe(true);
    expect(snap.trendState).toContain("UPTREND");
  });

  it("classifies uptrend, downtrend, and computes regime transition stability", () => {
    const up = makeSeries(70, 100, 0.6);
    const down = makeSeries(70, 142, -0.6, up.at(-1)!.openTime + 3_600_000);
    const combined = [...up, ...down];

    const snaps = [];
    for (let i = 60; i < combined.length; i++) {
      snaps.push(
        detectMarketRegimeV2({
          instrument: "ETHUSDT",
          timeframe: "1h",
          candles: combined.slice(0, i + 1),
          evaluationTimestamp: combined[i]!.closeTime
        })
      );
    }

    const stability = analyzeRegimeSeriesStability(snaps);
    expect(stability.totalSnapshots).toBe(snaps.length);
    expect(stability.trendTransitionCount).toBeGreaterThanOrEqual(1);
    expect(Object.keys(stability.timeSpentPctByTrend).length).toBeGreaterThanOrEqual(2);
  });
});
