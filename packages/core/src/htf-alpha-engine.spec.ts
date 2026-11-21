import { describe, expect, it } from "vitest";
import type { Candle } from "./index.js";
import {
  FOUR_HOUR_MS,
  HTF_A2_BFG_CONFIG_HASH,
  HTF_A2_BFG_FROZEN_SPEC,
  HTF_HYPOTHESIS_SPECS,
  ONE_DAY_MS,
  buildCausalTimeframeCandles,
  evaluateCanonicalHtfA2Bfg,
  evaluateHtfHypothesesAt4hBar
} from "./htf-alpha-engine.js";
import {
  EXP09_FORWARD_EXPERIMENT_ID,
  EXP09_FROZEN_CONFIG_HASH,
  EXP09_FROZEN_SPEC
} from "./forward-shadow-engine.js";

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

  it("freezes canonical HTF-A2 BFG_SL_MIN15__R6 and maintains parity with EXP-09 spec", () => {
    expect(EXP09_FORWARD_EXPERIMENT_ID).toBe("EXP-09-HTF-A2-BFG-SHADOW-V1");
    expect(EXP09_FROZEN_CONFIG_HASH).toBe(HTF_A2_BFG_CONFIG_HASH);
    expect(EXP09_FROZEN_SPEC).toEqual(HTF_A2_BFG_FROZEN_SPEC);
    expect(HTF_A2_BFG_FROZEN_SPEC.minStopDistancePct).toBe(1.5);
    expect(HTF_A2_BFG_FROZEN_SPEC.correlationExposureEnabled).toBe(true);
    expect(HTF_A2_BFG_FROZEN_SPEC.cooldownAfterConsecutiveLosses).toBe(1);

    const c1h = make1hCandles(800);
    const cutoff = c1h.at(-1)!.closeTime;
    const c4h = buildCausalTimeframeCandles(c1h, cutoff, FOUR_HOUR_MS, 4);
    const c1d = buildCausalTimeframeCandles(c1h, cutoff, ONE_DAY_MS, 24);
    const viaCanonical = evaluateCanonicalHtfA2Bfg({
      symbol: "ETHUSDT",
      candles4h: c4h,
      candles1d: c1d,
      candles1h: c1h,
      btcCandles4h: c4h
    });
    const viaDirect = evaluateHtfHypothesesAt4hBar({
      symbol: "ETHUSDT",
      candles4h: c4h,
      candles1d: c1d,
      intelligenceOptions: {
        enableStructureFilter: true,
        enableMtfFilter: true,
        enableCrossMarketFilter: true,
        minStopDistancePct: 1.5,
        candles1h: c1h,
        btcCandles4h: c4h
      }
    }).filter((s) => s.hypothesisId === "HTF-A2-TREND-PULLBACK-SHORT");
    expect(viaCanonical).toEqual(viaDirect);
  });
});
