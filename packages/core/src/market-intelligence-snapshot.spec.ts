import { describe, expect, it } from "vitest";
import type { Candle } from "./index.js";
import {
  buildMarketIntelligenceSnapshot,
  evaluateSignalWithIntelligence
} from "./market-intelligence-snapshot.js";

function makeSeries(count: number, stepMs: number, startPrice: number, drift: number, startMs = Date.UTC(2026, 0, 1)): Candle[] {
  return Array.from({ length: count }, (_, i) => {
    const close = startPrice + i * drift;
    const open = close - drift * 0.5;
    return {
      openTime: startMs + i * stepMs,
      closeTime: startMs + (i + 1) * stepMs - 1,
      open,
      high: Math.max(open, close) + 0.5,
      low: Math.min(open, close) - 0.5,
      close,
      volume: 100,
      complete: true
    };
  });
}

describe("MarketIntelligenceSnapshot & SignalIntegration", () => {
  it("builds a reproducible COMPLETE snapshot and preserves deterministic signal levels", () => {
    const startMs = Date.UTC(2026, 0, 1);
    const snapTs = startMs + 90 * 86_400_000;
    const snap = buildMarketIntelligenceSnapshot({
      symbol: "BTCUSDT",
      market: "crypto_perpetual",
      provider: "binance_usdm",
      snapshotTimestamp: snapTs,
      candlesByTimeframe: {
        "1d": makeSeries(90, 86_400_000, 100, 0.5, startMs),
        "4h": makeSeries(90, 14_400_000, 100, 0.2, snapTs - 90 * 14_400_000),
        "1h": makeSeries(90, 3_600_000, 100, 0.1, snapTs - 90 * 3_600_000),
        "15m": makeSeries(90, 900_000, 100, 0.05, snapTs - 90 * 900_000)
      }
    });
    expect(snap.intelligenceState).toBe("COMPLETE");
    expect(snap.aiStatus).toBe("AI_UNAVAILABLE");

    // Disabled/unapproved strategy is hard-blocked; entry/SL/TP are never altered
    const evalBlocked = evaluateSignalWithIntelligence({
      snapshot: snap,
      strategyKey: "ema-trend-pullback",
      strategyVersion: 1,
      direction: "LONG",
      entry: 145,
      stopLoss: 140,
      targets: [155, 160],
      quantitativeValid: true,
      strategyEnabled: false,
      strategyApproved: false,
      instrumentAvailable: true
    });
    expect(evalBlocked.eligible).toBe(false);
    expect(evalBlocked.hardBlockers).toContain("strategy_disabled");
    expect(evalBlocked.hardBlockers).toContain("strategy_unapproved");
    expect(evalBlocked.preservedLevels).toEqual({
      direction: "LONG",
      entry: 145,
      stopLoss: 140,
      targets: [155, 160]
    });

    // Countertrend SHORT produces advisory warning without altering levels
    const evalWarn = evaluateSignalWithIntelligence({
      snapshot: snap,
      strategyKey: "ema-trend-pullback",
      strategyVersion: 1,
      direction: "SHORT",
      entry: 145,
      stopLoss: 150,
      targets: [135],
      quantitativeValid: true,
      strategyEnabled: true,
      strategyApproved: true,
      instrumentAvailable: true
    });
    expect(evalWarn.eligible).toBe(true);
    expect(evalWarn.advisoryWarnings.some((w) => w.includes("conflicts with HTF bias"))).toBe(true);
  });

  it("hard-blocks signals when market data quality is STALE", () => {
    const startMs = Date.UTC(2026, 0, 1);
    const snapTs = startMs + 90 * 86_400_000;
    const staleSnap = buildMarketIntelligenceSnapshot({
      symbol: "BTCUSDT",
      market: "crypto_perpetual",
      provider: "binance_usdm",
      snapshotTimestamp: snapTs,
      candlesByTimeframe: {
        "1d": makeSeries(90, 86_400_000, 100, 0.5, startMs),
        "4h": makeSeries(90, 14_400_000, 100, 0.2, snapTs - 90 * 14_400_000)
      },
      dataQualityByTimeframe: { "1d": "HEALTHY", "4h": "STALE" }
    });
    expect(staleSnap.intelligenceState).toBe("STALE");
    const evalRes = evaluateSignalWithIntelligence({
      snapshot: staleSnap,
      strategyKey: "ema-trend-pullback",
      strategyVersion: 1,
      direction: "LONG",
      entry: 145,
      stopLoss: 140,
      targets: [155],
      quantitativeValid: true,
      strategyEnabled: true,
      strategyApproved: true,
      instrumentAvailable: true
    });
    expect(evalRes.eligible).toBe(false);
    expect(evalRes.hardBlockers).toContain("data_quality_stale");
  });
});
