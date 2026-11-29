import { describe, expect, it } from "vitest";
import {
  computeDeterministicSignalId,
  escapeTelegramHtml,
  evaluatePreSendGates,
  formatCryptoSignalHtml,
  formatLifecycleUpdateHtml,
  validateAiContextNote,
  type SignalOutputRecord
} from "./index.js";

function makeSampleSignal(overrides: Partial<SignalOutputRecord> = {}): SignalOutputRecord {
  const signalId = computeDeterministicSignalId({
    specHash: "068e5134cf68ba45",
    symbol: "BTCUSDT",
    timeframe: "1h",
    candleCloseTime: "2026-11-29T18:59:59.999Z",
    direction: "LONG"
  });
  return {
    signalId,
    symbol: "BTCUSDT",
    direction: "LONG",
    timeframe: "1h",
    candleCloseTime: "2026-11-29T18:59:59.999Z",
    strategyId: "SYNTHETIC-TEST-V1",
    strategyVersion: "1.0.0",
    strategyTier: "SYNTHETIC_TEST",
    specHash: "068e5134cf68ba45",
    isSynthetic: true,
    regime: "TREND_UP",
    entry: { price: 90000, min: 89900, max: 90100 },
    stopLoss: 88200,
    targets: [
      { label: "TP1", price: 92700, rewardRisk: 1.5, allocationPct: 50 },
      { label: "TP2", price: 93600, rewardRisk: 2.0, allocationPct: 30 },
      { label: "TP3", price: 95400, rewardRisk: 3.0, allocationPct: 20 }
    ],
    rewardRisk: 2.0,
    riskPctOfPrice: 2.0,
    htfAlignmentSummary: "4h EMA20 > EMA50 aligned",
    htfConflicts: [],
    reasons: ["Synthetic test signal <script>alert(1)</script>"],
    riskWarnings: ["High volatility"],
    validityWindowSeconds: 3600,
    expiresAt: "2026-11-29T20:00:00.000Z",
    createdAt: "2026-11-29T19:00:00.000Z",
    dataFreshnessSeconds: 12,
    ...overrides
  };
}

describe("Phase 3 Signal Output Schema, Gates & Formatting", () => {
  it("computes deterministic signalId idempotency keys", () => {
    const a = computeDeterministicSignalId({
      specHash: "abc123",
      symbol: "btcusdt",
      timeframe: "1h",
      candleCloseTime: "2026-11-29T18:59:59.999Z",
      direction: "LONG"
    });
    const b = computeDeterministicSignalId({
      specHash: "abc123",
      symbol: "BTCUSDT",
      timeframe: "1h",
      candleCloseTime: "2026-11-29T18:59:59.999Z",
      direction: "LONG"
    });
    expect(a).toBe(b);
    expect(a).toHaveLength(24);
  });

  it("enforces all pre-send gates deterministically", () => {
    const sig = makeSampleSignal();
    const ok = evaluatePreSendGates({
      signal: sig,
      symbolFresh: true,
      htfFresh: true,
      duplicateExists: false,
      cooldownActive: false,
      openSignalCount: 1,
      sameDirectionHighCorrCount: 0,
      currentPrice: 90100,
      systemHealthStatus: "ok",
      deliveryPaused: false
    });
    expect(ok.allowed).toBe(true);

    const blocked = evaluatePreSendGates({
      signal: makeSampleSignal({ strategyTier: "SHADOW", rewardRisk: 1.1 }),
      symbolFresh: false,
      htfFresh: false,
      duplicateExists: true,
      cooldownActive: true,
      openSignalCount: 5,
      sameDirectionHighCorrCount: 2,
      currentPrice: 92000,
      systemHealthStatus: "error",
      deliveryPaused: true
    });
    expect(blocked.allowed).toBe(false);
    expect(blocked.reasonCodes).toContain("TIER_NOT_SENDABLE");
    expect(blocked.reasonCodes).toContain("STALE_SYMBOL_DATA");
    expect(blocked.reasonCodes).toContain("DUPLICATE_SIGNAL");
    expect(blocked.reasonCodes).toContain("CORRELATED_EXPOSURE_CAP");
    expect(blocked.reasonCodes).toContain("ENTRY_TOLERANCE_EXCEEDED");
    expect(blocked.reasonCodes).toContain("SYSTEM_HEALTH_DEGRADED");
    expect(blocked.reasonCodes).toContain("DELIVERY_PAUSED");
  });

  it("HTML-escapes dynamic text, validates AI levels, and formats lifecycle updates", () => {
    const sig = makeSampleSignal({
      aiContextNote: "Price near 90000 aligns with 4h structure."
    });
    const html = formatCryptoSignalHtml(sig);
    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(html).toContain("TEST / SYNTHETIC");
    expect(html).toContain("Hypothetical research signal. Not financial advice. No execution.");
    expect(html).toContain("AI Note:");

    // AI note with altered price level must be dropped
    expect(validateAiContextNote("Entry is actually 85000", sig)).toBeUndefined();
    expect(escapeTelegramHtml("A & B < C > D")).toBe("A &amp; B &lt; C &gt; D");

    const lc = formatLifecycleUpdateHtml({
      symbol: "BTCUSDT",
      direction: "LONG",
      timeframe: "1h",
      eventType: "TP1_HIT",
      realizedNetR: 1.45,
      price: 92700,
      isSynthetic: true
    });
    expect(lc).toContain("TP1_HIT");
    expect(lc).toContain("+1.45R");
  });
});
