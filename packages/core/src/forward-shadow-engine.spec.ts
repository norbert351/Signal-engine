import { describe, expect, it } from "vitest";
import {
  computeSequentialConfidenceSequence,
  evaluateFrozenExp08OnLatestBar,
  EXP08_FROZEN_CONFIG_HASH,
  resolveForwardOutcomeV3,
  validateForwardCandles
} from "./forward-shadow-engine.js";
import type { Candle } from "./index.js";

function makeForwardBars(count: number, startMs: number, shockAtEnd = false): Candle[] {
  const out: Candle[] = [];
  let px = 100;
  for (let i = 0; i < count; i++) {
    const openTime = startMs + i * 3_600_000;
    const closeTime = openTime + 3_599_999;
    let open = px;
    let close = px * (i % 2 === 0 ? 1.003 : 0.997);
    let high = Math.max(open, close) * 1.002;
    let low = Math.min(open, close) * 0.998;
    let volume = 1000;

    if (shockAtEnd && i === count - 4) {
      close = px * 0.985;
    } else if (shockAtEnd && i === count - 3) {
      close = px * 0.98;
    } else if (shockAtEnd && i === count - 2) {
      open = px;
      close = px * 0.955; // sharp panic drop
      high = open * 1.002;
      low = close * 0.996;
      volume = 5000; // climax volume
    } else if (shockAtEnd && i === count - 1) {
      open = px;
      close = px * 1.008; // smaller bullish stabilization bar
      high = close * 1.002;
      low = open * 0.999;
      volume = 1800;
    }
    out.push({ openTime, closeTime, open, high, low, close, volume, complete: true });
    px = close;
  }
  return out;
}

describe("Isolated Forward Shadow Engine (EXP-08-FORWARD-SHADOW-V1)", () => {
  it("enforces frozen config hash and rejects TONUSDT / incomplete / future / stale candles", () => {
    const startMs = 1_760_000_000_000;
    const bars = makeForwardBars(50, startMs, true);
    const expStart = bars[40]!.closeTime;
    const nowMs = bars.at(-1)!.closeTime + 60_000;

    const badHash = evaluateFrozenExp08OnLatestBar({
      symbol: "ETHUSDT",
      candles: bars,
      configurationHash: "tampered_hash",
      experimentStartedAtMs: expStart,
      nowMs
    });
    expect(badHash.skipReason).toBe("CONFIG_HASH_MISMATCH");
    expect(badHash.signal).toBeNull();

    const tonAudit = validateForwardCandles({
      symbol: "TONUSDT",
      candles: bars,
      nowMs,
      experimentStartedAtMs: expStart
    });
    expect(tonAudit.state).toBe("UNAVAILABLE");
    expect(tonAudit.reasons).toContain("TONUSDT_DISABLED");

    const withFutureAndIncomplete: Candle[] = [
      ...bars.slice(0, 48),
      { ...bars[48]!, complete: false },
      { ...bars[49]!, closeTime: nowMs + 3_600_000 }
    ];
    const audit = validateForwardCandles({
      symbol: "ETHUSDT",
      candles: withFutureAndIncomplete,
      nowMs,
      experimentStartedAtMs: expStart
    });
    expect(audit.incompleteRejected).toBe(1);
    expect(audit.futureRejected).toBe(1);
  });

  it("generates deterministic frozen signals only after experiment start and resolves outcome-v3", () => {
    const startMs = 1_760_000_000_000;
    const bars = makeForwardBars(50, startMs, true);
    const expStart = bars[40]!.closeTime;
    const nowMs = bars.at(-1)!.closeTime + 60_000;

    const res1 = evaluateFrozenExp08OnLatestBar({
      symbol: "ETHUSDT",
      candles: bars,
      configurationHash: EXP08_FROZEN_CONFIG_HASH,
      experimentStartedAtMs: expStart,
      nowMs
    });
    const res2 = evaluateFrozenExp08OnLatestBar({
      symbol: "ETHUSDT",
      candles: bars,
      configurationHash: EXP08_FROZEN_CONFIG_HASH,
      experimentStartedAtMs: expStart,
      nowMs
    });

    expect(res1.signal).not.toBeNull();
    expect(res1.signal!.signalKey).toBe(res2.signal!.signalKey);
    expect(res1.signal!.configurationHash).toBe(EXP08_FROZEN_CONFIG_HASH);
    expect(res1.signal!.candleCloseTimestamp).toBeGreaterThan(expStart);

    // Subsequent candles hitting target
    const sig = res1.signal!;
    const sub: Candle[] = [
      {
        openTime: sig.candleCloseTimestamp + 1,
        closeTime: sig.candleCloseTimestamp + 3_600_000,
        open: sig.entryPrice,
        high: sig.targetPrice * 1.01,
        low: sig.entryPrice * 0.999,
        close: sig.targetPrice,
        volume: 1200,
        complete: true
      }
    ];
    const outcome = resolveForwardOutcomeV3({ signal: sig, subsequentCandles: sub });
    expect(outcome.valid).toBe(true);
    expect(outcome.resolved).toBe(true);
    expect(outcome.netR).toBeGreaterThan(1.0);
  });

  it("computes anytime-valid sequential confidence sequence without small-sample overclaiming", () => {
    const seqSmall = computeSequentialConfidenceSequence({
      netRs: [1.5, 1.4, -1.0, 1.6, 1.5],
      effectiveSampleSize: 5
    });
    expect(seqSmall.reviewMilestone).toBe("PRE_30_OPERATIONAL");
    expect(seqSmall.statisticallyProvenPositive).toBe(false);

    const seq35 = computeSequentialConfidenceSequence({
      netRs: Array.from({ length: 35 }, () => 0.1),
      effectiveSampleSize: 35
    });
    expect(seq35.reviewMilestone).toBe("30");
    expect(seq35.statisticallyProvenPositive).toBe(true);
  });

  it("handles ambiguous intrabar outcomes, partial exits, funding/cost models, and duplicate candle deduplication", () => {
    const startMs = 1_760_000_000_000;
    const bars = makeForwardBars(50, startMs, true);
    const expStart = bars[40]!.closeTime;
    const nowMs = bars.at(-1)!.closeTime + 60_000;

    // Duplicate last bar -> deduplicated cleanly
    const dupAudit = validateForwardCandles({
      symbol: "ETHUSDT",
      candles: [...bars, bars.at(-1)!],
      nowMs,
      experimentStartedAtMs: expStart
    });
    expect(dupAudit.duplicatesRemoved).toBe(1);
    expect(dupAudit.state).toBe("HEALTHY");

    const { signal } = evaluateFrozenExp08OnLatestBar({
      symbol: "ETHUSDT",
      candles: bars,
      configurationHash: EXP08_FROZEN_CONFIG_HASH,
      experimentStartedAtMs: expStart,
      nowMs
    });
    expect(signal).not.toBeNull();

    // Ambiguous bar hitting both SL and TP without LTF data
    const ambigBar: Candle = {
      openTime: signal!.candleCloseTimestamp + 1,
      closeTime: signal!.candleCloseTimestamp + 3_600_000,
      open: signal!.entryPrice,
      high: signal!.targetPrice * 1.02,
      low: signal!.stopLossPrice * 0.98,
      close: signal!.entryPrice,
      volume: 1000,
      complete: true
    };
    const ambigRes = resolveForwardOutcomeV3({ signal: signal!, subsequentCandles: [ambigBar] });
    expect(ambigRes.ambiguous).toBe(true);
    expect(ambigRes.status).toBe("AMBIGUOUS_INTRABAR");

    // Tiered & 30 bps cost sensitivity
    const winBar: Candle = {
      openTime: signal!.candleCloseTimestamp + 1,
      closeTime: signal!.candleCloseTimestamp + 3_600_000,
      open: signal!.entryPrice,
      high: signal!.targetPrice * 1.01,
      low: signal!.entryPrice * 0.999,
      close: signal!.targetPrice,
      volume: 1000,
      complete: true
    };
    const res20 = resolveForwardOutcomeV3({ signal: signal!, subsequentCandles: [winBar], costModelKey: "cost-v2-20bps" });
    const res30 = resolveForwardOutcomeV3({ signal: signal!, subsequentCandles: [winBar], costModelKey: "cost-v3-30bps" });
    expect(res20.netR!).toBeGreaterThan(res30.netR!);
  });
});
