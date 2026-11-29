import { describe, expect, it } from "vitest";
import {
  CRYPTO_KB_CONFLICT_RESOLUTIONS,
  CRYPTO_KB_STRATEGY_SPECS,
  MAX_PRE_REGISTERED_VARIANTS,
  evaluateCryptoKbStrategy,
  type Candle
} from "./index.js";

function makeCandles(closes: number[], startMs = 1_700_000_000_000, stepMs = 3_600_000): Candle[] {
  return closes.map((c, idx) => {
    const open = idx === 0 ? c * 0.999 : closes[idx - 1]!;
    const high = Math.max(open, c) * 1.003;
    const low = Math.min(open, c) * 0.997;
    return {
      openTime: startMs + idx * stepMs,
      closeTime: startMs + (idx + 1) * stepMs - 1,
      open,
      high,
      low,
      close: c,
      volume: 1000 + idx * 10,
      complete: true
    };
  });
}

describe("Crypto KB Pre-Registered Specs & Strategies", () => {
  it("enforces max 12 pre-registered variants, frozen hashes, and 4 conflict resolutions", () => {
    expect(CRYPTO_KB_STRATEGY_SPECS.length).toBeLessThanOrEqual(MAX_PRE_REGISTERED_VARIANTS);
    expect(CRYPTO_KB_STRATEGY_SPECS.length).toBe(12);
    expect(CRYPTO_KB_CONFLICT_RESOLUTIONS.length).toBe(4);
    const hashes = new Set(CRYPTO_KB_STRATEGY_SPECS.map((s) => s.specHash));
    expect(hashes.size).toBe(12);
  });

  it("ignores incomplete candles and prevents future HTF lookahead", () => {
    const entry = makeCandles(Array.from({ length: 80 }, (_, i) => 100 + i * 0.5));
    const lastClose = entry[entry.length - 1]!.closeTime;
    const htfStep = 14_400_000;
    const htf = makeCandles(
      Array.from({ length: 70 }, (_, i) => 95 + i * 0.6),
      lastClose + 1 - 70 * htfStep,
      htfStep
    );

    const sigBase = evaluateCryptoKbStrategy("KB-EMP-EMA-PULLBACK-1H", entry, htf);
    // Append an extreme future HTF candle after lastClose; must not change result
    const htfLastClose = htf[htf.length - 1]!.closeTime;
    const htfWithFuture: Candle[] = [
      ...htf,
      {
        openTime: htfLastClose + 1,
        closeTime: htfLastClose + htfStep,
        open: 1000,
        high: 1200,
        low: 10,
        close: 10,
        volume: 99999,
        complete: true
      }
    ];
    const sigFuture = evaluateCryptoKbStrategy("KB-EMP-EMA-PULLBACK-1H", entry, htfWithFuture);
    expect(sigFuture).toEqual(sigBase);

    // Append incomplete entry candle; must be ignored
    const entryWithIncomplete: Candle[] = [
      ...entry,
      { ...entry[entry.length - 1]!, openTime: lastClose + 1, closeTime: lastClose + 3_600_000, complete: false }
    ];
    expect(evaluateCryptoKbStrategy("KB-EMP-EMA-PULLBACK-1H", entryWithIncomplete, htf)).toEqual(sigBase);
  });

  it("detects golden Pin Bar at S/R for KB-CTB-SR-PIN-1H", () => {
    const closes = Array.from({ length: 65 }, (_, i) => 100 + i * 0.4);
    const entry = makeCandles(closes);
    // Create a confirmed swing low around index 55 at 119.0, then a Pin Bar at the last bar touching ~119.0
    entry[55] = { ...entry[55]!, low: 119.0, high: 122.0, open: 121.0, close: 121.5 };
    entry[56] = { ...entry[56]!, low: 120.5 };
    entry[57] = { ...entry[57]!, low: 121.0 };
    const last = entry[entry.length - 1]!;
    entry[entry.length - 1] = {
      ...last,
      open: 125.0,
      close: 125.5,
      high: 125.6,
      low: 119.1
    };
    const htf = makeCandles(Array.from({ length: 65 }, (_, i) => 90 + i * 0.6), 1_700_000_000_000, 14_400_000);
    const sig = evaluateCryptoKbStrategy("KB-CTB-SR-PIN-1H", entry, htf);
    expect(sig).not.toBeNull();
    expect(sig?.direction).toBe("LONG");
    expect(sig?.targets.length).toBe(3);
  });

  it("detects golden Liquidity Sweep + BMS for KB-SWEEP-BMS-15M", () => {
    const closes = Array.from({ length: 50 }, (_, i) => 100 + Math.sin(i / 4) * 0.5);
    const entry = makeCandles(closes, 1_700_000_000_000, 900_000);
    // Earlier confirmed swing high at index 25
    entry[25] = { ...entry[25]!, high: 101.1 };
    // Confirmed swing low at index 35
    entry[33] = { ...entry[33]!, low: 99.6 };
    entry[34] = { ...entry[34]!, low: 99.5 };
    entry[35] = { ...entry[35]!, low: 99.0 };
    entry[36] = { ...entry[36]!, low: 99.5 };
    entry[37] = { ...entry[37]!, low: 99.7 };
    // Confirmed swing high at index 40 (after swing low 35)
    entry[38] = { ...entry[38]!, high: 100.6 };
    entry[39] = { ...entry[39]!, high: 100.7 };
    entry[40] = { ...entry[40]!, high: 101.0 };
    entry[41] = { ...entry[41]!, high: 100.7 };
    entry[42] = { ...entry[42]!, high: 100.5 };
    // Sweep of 99.0 at index 46
    entry[46] = { ...entry[46]!, low: 98.8, close: 99.3, open: 99.2, high: 99.5 };
    // BMS close above 101.0 at last bar (index 49)
    entry[49] = { ...entry[49]!, open: 100.8, close: 101.3, high: 101.4, low: 100.7 };
    const sig = evaluateCryptoKbStrategy("KB-SWEEP-BMS-15M", entry, []);
    expect(sig).not.toBeNull();
    expect(sig?.direction).toBe("LONG");
  });
});
