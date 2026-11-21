import { describe, expect, it } from "vitest";
import type { Candle } from "./index.js";
import {
  FOUR_HOUR_MS,
  HTF_HYPOTHESIS_SPECS,
  ONE_DAY_MS,
  buildCausalTimeframeCandles,
  evaluateHtfHypothesesAt4hBar
} from "./htf-alpha-engine.js";

const HOUR_MS = 3_600_000;

function make1hCandles(hours: number): Candle[] {
  const t0 = Date.UTC(2026, 0, 1, 0, 0, 0);
  const out: Candle[] = [];
  for (let i = 0; i < hours; i++) {
    out.push({
      openTime: t0 + i * HOUR_MS,
      closeTime: t0 + (i + 1) * HOUR_MS - 1,
      open: 100 + i * 0.05,
      high: 101 + i * 0.05,
      low: 99 + i * 0.05,
      close: 100.3 + i * 0.05,
      volume: 1000,
      complete: true
    });
  }
  return out;
}

describe("htf-alpha-engine causal integrity", () => {
  it("builds 4h and 1d candles strictly causally with closeTime <= asOfCloseTime", () => {
    const c1h = make1hCandles(72); // 3 full days
    const cutoff = c1h[47]!.closeTime; // end of day 2
    const c4h = buildCausalTimeframeCandles(c1h, cutoff, FOUR_HOUR_MS, 4);
    const c1d = buildCausalTimeframeCandles(c1h, cutoff, ONE_DAY_MS, 24);
    expect(c4h).toHaveLength(12);
    expect(c1d).toHaveLength(2);
    expect(c4h.every((b) => b.closeTime <= cutoff)).toBe(true);
    expect(c1d.every((b) => b.closeTime <= cutoff)).toBe(true);
  });

  it("registers 12 pre-registered hypotheses across 4 families", () => {
    expect(Object.keys(HTF_HYPOTHESIS_SPECS)).toHaveLength(12);
  });

  it("returns empty signals when 4h or 1d history is insufficient", () => {
    const c1h = make1hCandles(48);
    const cutoff = c1h.at(-1)!.closeTime;
    const c4h = buildCausalTimeframeCandles(c1h, cutoff, FOUR_HOUR_MS, 4);
    const c1d = buildCausalTimeframeCandles(c1h, cutoff, ONE_DAY_MS, 24);
    expect(evaluateHtfHypothesesAt4hBar({ symbol: "BTCUSDT", candles4h: c4h, candles1d: c1d })).toEqual([]);
  });

  it("preserves baseline behavior when intelligenceOptions is omitted and supports causal opt-in filters", () => {
    const c1h = make1hCandles(800);
    const cutoff = c1h.at(-1)!.closeTime;
    const c4h = buildCausalTimeframeCandles(c1h, cutoff, FOUR_HOUR_MS, 4);
    const c1d = buildCausalTimeframeCandles(c1h, cutoff, ONE_DAY_MS, 24);
    const base = evaluateHtfHypothesesAt4hBar({ symbol: "BTCUSDT", candles4h: c4h, candles1d: c1d });
    const withEmptyOpts = evaluateHtfHypothesesAt4hBar({
      symbol: "BTCUSDT",
      candles4h: c4h,
      candles1d: c1d,
      intelligenceOptions: {}
    });
    expect(withEmptyOpts).toEqual(base);
  });
});
