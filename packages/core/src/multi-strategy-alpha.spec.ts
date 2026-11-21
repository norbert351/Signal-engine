import { describe, expect, it } from "vitest";
import type { Candle } from "./index.js";
import {
  ALPHA_STRATEGY_SPECS,
  buildCausal4hCandles,
  evaluateMultiStrategyAlphaAtBar
} from "./multi-strategy-alpha.js";

const HOUR_MS = 3_600_000;

function makeTrendCandles(count: number, startPrice = 100, step = 0.2): Candle[] {
  const out: Candle[] = [];
  const t0 = Date.UTC(2026, 0, 1, 0, 0, 0);
  let p = startPrice;
  for (let i = 0; i < count; i++) {
    const open = p;
    const close = p + step;
    out.push({
      openTime: t0 + i * HOUR_MS,
      closeTime: t0 + (i + 1) * HOUR_MS - 1,
      open,
      high: Math.max(open, close) + 0.5,
      low: Math.min(open, close) - 0.5,
      close,
      volume: 1000 + (i % 5) * 100,
      complete: true
    });
    p = close;
  }
  return out;
}

describe("multi-strategy-alpha causal & deterministic checks", () => {
  it("builds 4h candles strictly causally without future 1h leakage", () => {
    const c1h = makeTrendCandles(24);
    const cutoff = c1h[11]!.closeTime; // exactly 3 complete 4h bars (0..3, 4..7, 8..11)
    const c4h = buildCausal4hCandles(c1h, cutoff);
    expect(c4h).toHaveLength(3);
    expect(c4h.every((b) => b.closeTime <= cutoff)).toBe(true);
  });

  it("ignores incomplete 1h candles and returns insufficient history when too short", () => {
    const c1h = makeTrendCandles(50);
    c1h.push({ ...c1h[49]!, openTime: c1h[49]!.openTime + HOUR_MS, closeTime: c1h[49]!.closeTime + HOUR_MS, complete: false });
    const res = evaluateMultiStrategyAlphaAtBar({ symbol: "BTCUSDT", candles1h: c1h });
    expect(res).toHaveLength(5);
    expect(res.every((r) => r.signal === null && r.rejectionReason === "INSUFFICIENT_1H_HISTORY")).toBe(true);
  });

  it("registers all 5 independent strategy specs with RR >= 2.0 and both directions", () => {
    const ids = Object.keys(ALPHA_STRATEGY_SPECS) as Array<keyof typeof ALPHA_STRATEGY_SPECS>;
    expect(ids).toHaveLength(5);
    for (const id of ids) {
      const spec = ALPHA_STRATEGY_SPECS[id];
      expect(spec.rrTarget).toBeGreaterThanOrEqual(2.0);
      expect(spec.allowedDirections).toEqual(["LONG", "SHORT"]);
    }
  });
});
