import { describe, expect, it } from "vitest";
import { CRYPTO_KB_V2_SPECS, evaluateCryptoKbV2Strategy, type Candle } from "./index.js";

function makeCandles(closes: number[], startMs = 1_700_000_000_000, stepMs = 3_600_000): Candle[] {
  return closes.map((c, idx) => {
    const open = idx === 0 ? c * 0.999 : closes[idx - 1]!;
    return {
      openTime: startMs + idx * stepMs,
      closeTime: startMs + (idx + 1) * stepMs - 1,
      open,
      high: Math.max(open, c) * 1.003,
      low: Math.min(open, c) * 0.997,
      close: c,
      volume: 1000,
      complete: true
    };
  });
}

describe("Crypto KB v2 Pre-Registered Specs", () => {
  it("freezes 4 unique v2 hashes and prevents future HTF lookahead", () => {
    expect(CRYPTO_KB_V2_SPECS).toHaveLength(4);
    expect(new Set(CRYPTO_KB_V2_SPECS.map((s) => s.specHash)).size).toBe(4);

    const entry = makeCandles(Array.from({ length: 80 }, (_, i) => 100 + i * 0.5));
    const lastClose = entry[entry.length - 1]!.closeTime;
    const htfStep = 14_400_000;
    const htf = makeCandles(
      Array.from({ length: 70 }, (_, i) => 95 + i * 0.8),
      lastClose + 1 - 70 * htfStep,
      htfStep
    );
    const base = evaluateCryptoKbV2Strategy("KB-EMP-EMA-PULLBACK-1H-V2", entry, htf);
    const htfLast = htf[htf.length - 1]!.closeTime;
    const withFuture: Candle[] = [
      ...htf,
      { openTime: htfLast + 1, closeTime: htfLast + htfStep, open: 1000, high: 1200, low: 5, close: 5, complete: true }
    ];
    expect(evaluateCryptoKbV2Strategy("KB-EMP-EMA-PULLBACK-1H-V2", entry, withFuture)).toEqual(base);
  });
});
