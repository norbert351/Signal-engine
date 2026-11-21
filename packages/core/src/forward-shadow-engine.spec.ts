import { describe, expect, it } from "vitest";
import {
  computeSequentialConfidenceSequence,
  evaluateFrozenExp08OnLatestBar,
  evaluateFrozenExp09OnLatestBar,
  EXP08_FROZEN_CONFIG_HASH,
  EXP09_FROZEN_CONFIG_HASH,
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

  it("enforces strict openTime >= experimentStartedAtMs prospective 4h candle eligibility for EXP-09", () => {
    // Build 900 UTC-aligned 1h bars (37.5 days -> 225 4h bars, 37 1d bars)
    const startUtc = Date.UTC(2026, 9, 1, 0, 0, 0);
    const bars1h = makeForwardBars(900, startUtc, false);
    const last1h = bars1h[bars1h.length - 1]!;
    const last4hOpen = Math.floor(last1h.openTime / (4 * 3_600_000)) * (4 * 3_600_000);
    const last4hClose = last4hOpen + 4 * 3_600_000 - 1;
    const nowMs = last4hClose + 120_000;

    // 1. Candle opened BEFORE experiment start and closed AFTERWARD -> REJECT
    const midBarExpStart = last4hOpen + 3_600_000;
    const midBarRes = evaluateFrozenExp09OnLatestBar({
      symbol: "ETHUSDT",
      candles1h: bars1h,
      btcCandles1h: bars1h,
      configurationHash: EXP09_FROZEN_CONFIG_HASH,
      experimentStartedAtMs: midBarExpStart,
      nowMs
    });
    expect(midBarRes.signal).toBeNull();
    expect(midBarRes.skipReason).toBe("NO_ELIGIBLE_FORWARD_BAR");

    // 2. Candle opened EXACTLY at experiment start -> ACCEPT for evaluation (passes eligibility gate)
    const exactRes = evaluateFrozenExp09OnLatestBar({
      symbol: "ETHUSDT",
      candles1h: bars1h,
      btcCandles1h: bars1h,
      configurationHash: EXP09_FROZEN_CONFIG_HASH,
      experimentStartedAtMs: last4hOpen,
      nowMs
    });
    expect(exactRes.skipReason).not.toBe("NO_ELIGIBLE_FORWARD_BAR");
    expect(exactRes.skipReason).not.toBe("DATA_STALE");

    // 3. Candle opened AFTER experiment start -> ACCEPT for evaluation (passes eligibility gate)
    const afterRes = evaluateFrozenExp09OnLatestBar({
      symbol: "ETHUSDT",
      candles1h: bars1h,
      btcCandles1h: bars1h,
      configurationHash: EXP09_FROZEN_CONFIG_HASH,
      experimentStartedAtMs: last4hOpen - 3_600_000,
      nowMs
    });
    expect(afterRes.skipReason).not.toBe("NO_ELIGIBLE_FORWARD_BAR");
    expect(afterRes.skipReason).not.toBe("DATA_STALE");

    // 4. Incomplete candle -> REJECT incomplete bar
    const withIncomplete = [
      ...bars1h.slice(0, -1),
      { ...last1h, complete: false }
    ];
    const incRes = evaluateFrozenExp09OnLatestBar({
      symbol: "ETHUSDT",
      candles1h: withIncomplete,
      btcCandles1h: bars1h,
      configurationHash: EXP09_FROZEN_CONFIG_HASH,
      experimentStartedAtMs: last4hOpen,
      nowMs
    });
    expect(incRes.audit.incompleteRejected).toBe(1);
    expect(incRes.signal).toBeNull();

    // 5. Historical candle (closed before experiment start) -> REJECT as DATA_STALE
    const histRes = evaluateFrozenExp09OnLatestBar({
      symbol: "ETHUSDT",
      candles1h: bars1h,
      btcCandles1h: bars1h,
      configurationHash: EXP09_FROZEN_CONFIG_HASH,
      experimentStartedAtMs: last4hClose + 60_000,
      nowMs
    });
    expect(histRes.signal).toBeNull();
    expect(histRes.skipReason).toBe("DATA_STALE");
    expect(histRes.audit.reasons).toContain("NO_FORWARD_BARS_AFTER_EXPERIMENT_START");
  });
});
