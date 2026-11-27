import { describe, expect, it } from "vitest";
import { resolvePaperBarOrder, returnAfterCosts } from "./paper-math.js";
import { formatSignalMessage } from "./format.js";

const entry = new Date("2026-01-01T00:00:00Z");
const eightHoursLater = new Date("2026-01-01T08:00:00Z");

describe("paper return model", () => {
  it("computes long and short gross returns directionally", () => {
    expect(returnAfterCosts("LONG", 100, 110, 0, entry, entry, 0, "crypto_perpetual")).toBeCloseTo(0.1);
    expect(returnAfterCosts("SHORT", 100, 90, 0, entry, entry, 0, "crypto_perpetual")).toBeCloseTo(0.1);
  });

  it("subtracts round-trip costs", () => {
    expect(returnAfterCosts("LONG", 100, 110, 12, entry, entry, 0, "crypto_perpetual")).toBeCloseTo(0.0988);
  });

  it("charges positive funding to longs and credits shorts", () => {
    const long = returnAfterCosts("LONG", 100, 100, 0, entry, eightHoursLater, 8, "crypto_perpetual");
    const short = returnAfterCosts("SHORT", 100, 100, 0, entry, eightHoursLater, 8, "crypto_perpetual");
    expect(long).toBeLessThan(0);
    expect(short).toBeGreaterThan(0);
  });

  it("does not apply crypto funding to forex", () => {
    expect(returnAfterCosts("LONG", 100, 100, 0, entry, eightHoursLater, 8, "forex")).toBe(0);
  });
});

describe("signal message", () => {
  it("formats prices with symbol precision and includes the signal-only disclaimer", () => {
    const message = formatSignalMessage({
      symbol: "BTCUSDT",
      market: "crypto_perpetual",
      direction: "LONG",
      timeframe: "1h",
      confirmationTimeframe: "4h",
      strategyName: "EMA Trend Pullback",
      entry: 100,
      stop: 95,
      targets: [{ price: "110", allocationPct: 50 }, { price: "120", allocationPct: 50 }],
      rewardRisk: "2",
      qualityScore: "78.5",
      rationale: ["trend aligned"],
      invalidation: ["close below 95"],
      expiresAt: new Date("2026-01-01T12:00:00Z")
    });
    expect(message).toContain("Entry: 100.00");
    expect(message).toContain("TP1: 110.00");
    expect(message).toContain("Signal only. No trade has been placed.");
  });
});

describe("intrabar paper collision resolution", () => {
  it("records AMBIGUOUS when both stop and target are hit without LTF candles", () => {
    const res = resolvePaperBarOrder({
      direction: "LONG",
      barHigh: 112,
      barLow: 94,
      stopLoss: 95,
      targetPrice: 110
    });
    expect(res).toEqual({ outcome: "AMBIGUOUS" });
  });

  it("uses chronological LTF candles to resolve target-first or stop-first", () => {
    const t1 = new Date("2026-01-01T00:01:00Z");
    const t2 = new Date("2026-01-01T00:02:00Z");
    const targetFirst = resolvePaperBarOrder({
      direction: "LONG",
      barHigh: 112,
      barLow: 94,
      stopLoss: 95,
      targetPrice: 110,
      ltfBars: [
        { high: 111, low: 100, closeTime: t1 },
        { high: 102, low: 94, closeTime: t2 }
      ]
    });
    expect(targetFirst).toEqual({ outcome: "TARGET_FIRST", resolvedByLtf: true });

    const stopFirst = resolvePaperBarOrder({
      direction: "SHORT",
      barHigh: 106,
      barLow: 88,
      stopLoss: 105,
      targetPrice: 90,
      ltfBars: [
        { high: 106, low: 99, closeTime: t1 },
        { high: 95, low: 89, closeTime: t2 }
      ]
    });
    expect(stopFirst).toEqual({ outcome: "STOP_FIRST", resolvedByLtf: true });
  });
});
