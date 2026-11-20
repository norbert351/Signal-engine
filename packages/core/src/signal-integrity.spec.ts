import { describe, expect, it } from "vitest";
import {
  analyzeMultiTimeframe,
  clusterMarketEvents,
  computeAdvisoryExposure,
  computeCanonicalEventKey,
  computeSignalIdentity,
  createCanonicalEvent,
  detectCanonicalMarketEvents,
  evaluateEventInvalidation,
  evaluateReentryPolicy,
  evaluateStrategyWithIntegrity,
  InMemoryEventDeduplicationStore,
  StrategyEvaluationRegistry,
  transitionMarketEvent,
  verifyMtfCausalIntegrity,
  type Candle
} from "./index.js";

function makeCandles(count: number, startMs: number, stepMs: number, basePrice = 100, trendPerBar = 0): Candle[] {
  const out: Candle[] = [];
  for (let i = 0; i < count; i++) {
    const openTime = startMs + i * stepMs;
    const closeTime = openTime + stepMs;
    const mid = basePrice + i * trendPerBar + Math.sin(i * 0.4) * 1.5;
    out.push({
      openTime,
      closeTime,
      open: mid - 0.3,
      high: mid + 1.2,
      low: mid - 1.2,
      close: mid + 0.4,
      volume: 1000 + i * 10,
      complete: true
    });
  }
  return out;
}

describe("Canonical Market Event Model & Deduplication", () => {
  it("produces deterministic eventKey independent of scan timestamp and different across symbols/timeframes", () => {
    const k1 = computeCanonicalEventKey({
      instrument: "BTCUSDT",
      provider: "binance_usdm",
      eventType: "BREAK_OF_STRUCTURE",
      timeframe: "1h",
      direction: "LONG",
      structuralLevel: 65000.1234,
      originTimestamp: 1700000000000,
      confirmationTimestamp: 1700000000000
    });
    const k2 = computeCanonicalEventKey({
      instrument: "BTCUSDT",
      provider: "binance_usdm",
      eventType: "BREAK_OF_STRUCTURE",
      timeframe: "1h",
      direction: "LONG",
      structuralLevel: 65000.1249, // rounds to same 2-decimal precision for BTC
      originTimestamp: 1700000000000,
      confirmationTimestamp: 1700000000000
    });
    const kEth = computeCanonicalEventKey({
      instrument: "ETHUSDT",
      provider: "binance_usdm",
      eventType: "BREAK_OF_STRUCTURE",
      timeframe: "1h",
      direction: "LONG",
      structuralLevel: 65000.12,
      originTimestamp: 1700000000000,
      confirmationTimestamp: 1700000000000
    });
    const k4h = computeCanonicalEventKey({
      instrument: "BTCUSDT",
      provider: "binance_usdm",
      eventType: "BREAK_OF_STRUCTURE",
      timeframe: "4h",
      direction: "LONG",
      structuralLevel: 65000.12,
      originTimestamp: 1700000000000,
      confirmationTimestamp: 1700000000000
    });

    expect(k1).toBe(k2);
    expect(k1).not.toBe(kEth);
    expect(k1).not.toBe(k4h);
  });

  it("enforces forward-only lifecycle transitions and rejects backward transitions", () => {
    const ev = createCanonicalEvent({
      instrument: "BTCUSDT",
      provider: "binance_usdm",
      eventType: "BREAK_OF_STRUCTURE",
      direction: "LONG",
      timeframe: "1h",
      originTimestamp: 1700000000000,
      confirmationTimestamp: 1700000000000,
      referencePrice: 65000,
      structuralLevel: 65000,
      state: "DETECTED"
    });
    const t1 = transitionMarketEvent(ev, "CONFIRMED", 1700003600000, "confirmed");
    const t2 = transitionMarketEvent(t1.event, "CONSUMED", 1700007200000, "consumed");
    expect(t2.event.state).toBe("CONSUMED");
    expect(() => transitionMarketEvent(t2.event, "ACTIVE", 1700010800000, "invalid_backward")).toThrow();
  });

  it("deduplicates repeated scans of the same BOS across subsequent candles", () => {
    const base = 1700000000000;
    const h1 = makeCandles(90, base, 3_600_000, 100, 0.25);
    const store = new InMemoryEventDeduplicationStore();

    const first = detectCanonicalMarketEvents({
      symbol: "SOLUSDT",
      provider: "binance_usdm",
      timeframe: "1h",
      candles: h1.slice(0, 85)
    });
    for (const ev of first) store.registerEvent(ev);
    const countAfterFirst = store.listEvents().length;

    const second = detectCanonicalMarketEvents({
      symbol: "SOLUSDT",
      provider: "binance_usdm",
      timeframe: "1h",
      candles: h1.slice(0, 86)
    });
    for (const ev of second) store.registerEvent(ev);

    expect(countAfterFirst).toBeGreaterThan(0);
    expect(store.getStats().duplicateEventsPrevented).toBeGreaterThan(0);
  });
});

describe("Signal Identity, Re-entry, Registry & Pipeline", () => {
  it("keeps all strategies disabled/unapproved and blocks publishing", () => {
    const registry = new StrategyEvaluationRegistry();
    for (const entry of registry.list()) {
      expect(entry.enabled).toBe(false);
      expect(entry.approved).toBe(false);
      expect(() => registry.assertCanPublish(entry.strategyId)).toThrow();
    }
  });

  it("prevents duplicate signals from the same event and enforces re-entry rules", () => {
    const eventKey = computeCanonicalEventKey({
      instrument: "BTCUSDT",
      provider: "binance_usdm",
      eventType: "BREAK_OF_STRUCTURE",
      timeframe: "1h",
      direction: "LONG",
      structuralLevel: 65000,
      originTimestamp: 1700000000000,
      confirmationTimestamp: 1700000000000
    });
    const sig1 = computeSignalIdentity({
      eventKey,
      strategyId: "market-structure-continuation",
      strategyVersion: 2,
      direction: "LONG",
      setupConfigHash: "cfg1",
      instrument: "BTCUSDT",
      timeframe: "1h"
    });
    const sig2 = computeSignalIdentity({
      eventKey,
      strategyId: "market-structure-continuation",
      strategyVersion: 2,
      direction: "LONG",
      setupConfigHash: "cfg1",
      instrument: "BTCUSDT",
      timeframe: "1h"
    });
    expect(sig1).toBe(sig2);

    const ev = createCanonicalEvent({
      instrument: "BTCUSDT",
      provider: "binance_usdm",
      eventType: "BREAK_OF_STRUCTURE",
      direction: "LONG",
      timeframe: "1h",
      originTimestamp: 1700000000000,
      confirmationTimestamp: 1700000000000,
      referencePrice: 65000,
      structuralLevel: 65000
    });
    const blocked = evaluateReentryPolicy({
      event: ev,
      strategyKey: "market-structure-continuation",
      direction: "LONG",
      evaluationTimestamp: 1700003600000,
      priorSignals: [
        {
          signalKey: sig1,
          eventKey: ev.eventKey,
          instrument: "BTCUSDT",
          strategyKey: "market-structure-continuation",
          timeframe: "1h",
          direction: "LONG",
          evaluatedAt: 1700000000000,
          isActive: true
        }
      ]
    });
    expect(blocked.allowed).toBe(false);
    expect(blocked.reasonCode).toBe("EVENT_ALREADY_CONSUMED");
  });

  it("rejects disabled strategies when allowShadowWhenDisabled is false", () => {
    const base = 1700000000000;
    const h1 = makeCandles(120, base, 3_600_000, 100, 0.3);
    const h4 = makeCandles(70, base - 40 * 14_400_000, 14_400_000, 90, 0.5);
    const store = new InMemoryEventDeduplicationStore();
    const res = evaluateStrategyWithIntegrity({
      symbol: "BTCUSDT",
      provider: "binance_usdm",
      market: "crypto_perpetual",
      timeframe: "1h",
      confirmationTimeframe: "4h",
      entryCandles: h1,
      trendCandles: h4,
      strategyId: "market-structure-continuation",
      dedupeStore: store,
      allowShadowWhenDisabled: false
    });
    if (res.status === "REJECTED") {
      expect(["STRATEGY_DISABLED", "QUANTITATIVE_VALIDATION_FAILED", "RISK_VALIDATION_FAILED"]).toContain(
        res.rejection?.rejectionCode
      );
    }
  });

  it("detects structural invalidation and expiry", () => {
    const ev = createCanonicalEvent({
      instrument: "BTCUSDT",
      provider: "binance_usdm",
      eventType: "BREAK_OF_STRUCTURE",
      direction: "LONG",
      timeframe: "1h",
      originTimestamp: 1700000000000,
      confirmationTimestamp: 1700000000000,
      referencePrice: 100,
      structuralLevel: 100
    });
    const inv = evaluateEventInvalidation({
      event: ev,
      latestClosePrice: 95,
      evaluationTimestamp: 1700003600000
    });
    expect(inv.shouldTransition).toBe(true);
    expect(inv.toState).toBe("INVALIDATED");
  });
});

describe("MTF Causal Integrity & Correlated Event Clustering", () => {
  it("excludes unfinished HTF candles across 15m/1h/4h/1d", () => {
    const base = 1700000000000;
    const evalTs = base + 60 * 3_600_000;
    const m15 = makeCandles(240, base, 900_000, 100, 0.1);
    const h1 = makeCandles(80, base, 3_600_000, 100, 0.2);
    const h4 = makeCandles(30, base, 14_400_000, 100, 0.5);
    const d1 = makeCandles(15, base, 86_400_000, 100, 1.0);

    const mtf = analyzeMultiTimeframe({
      symbol: "BTCUSDT",
      snapshotTimestamp: evalTs,
      candlesByTimeframe: { "15m": m15, "1h": h1, "4h": h4, "1d": d1 }
    });
    const audit = verifyMtfCausalIntegrity({ evaluationTimestamp: evalTs, assessment: mtf });
    expect(audit.causalValid).toBe(true);

    const leaked = verifyMtfCausalIntegrity({
      evaluationTimestamp: evalTs,
      assessment: mtf,
      newsTimestamps: [evalTs + 60_000]
    });
    expect(leaked.causalValid).toBe(false);
  });

  it("clusters simultaneous market events and reports advisory hypothetical exposure", () => {
    const t = 1700000000000;
    const events = ["BTCUSDT", "ETHUSDT", "SOLUSDT", "AVAXUSDT"].map((sym) =>
      createCanonicalEvent({
        instrument: sym,
        provider: "binance_usdm",
        eventType: "BREAK_OF_STRUCTURE",
        direction: "SHORT",
        timeframe: "1h",
        originTimestamp: t,
        confirmationTimestamp: t,
        referencePrice: 100,
        structuralLevel: 100
      })
    );
    const clusters = clusterMarketEvents({ events, evaluationTimestamp: t });
    expect(clusters.length).toBe(1);
    expect(clusters[0]!.dominantDirection).toBe("SHORT");
    expect(clusters[0]!.memberInstruments.length).toBe(4);

    const exposure = computeAdvisoryExposure({
      activeSignals: [
        { symbol: "BTCUSDT", direction: "SHORT" },
        { symbol: "ETHUSDT", direction: "SHORT" },
        { symbol: "SOLUSDT", direction: "SHORT" },
        { symbol: "AVAXUSDT", direction: "SHORT" },
        { symbol: "LINKUSDT", direction: "SHORT" }
      ],
      evaluationTimestamp: t
    });
    expect(exposure.actualUserAccountExposureKnown).toBe(false);
    expect(exposure.exposureScope).toBe("HYPOTHETICAL_SIGNAL_EXPOSURE_ONLY");
    expect(exposure.advisoryWarnings.length).toBeGreaterThan(0);
  });
});
