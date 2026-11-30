import { describe, expect, it } from "vitest";
import {
  buildNextGenMarketConditionSnapshot,
  detectCausalChangePoint
} from "./nextgen-market-intelligence.js";
import {
  assessStrategySelectionIntelligence,
  evaluateStrategyRegimeCompatibility
} from "./nextgen-strategy-intelligence.js";
import type { DonchianBarInput } from "./donchian-swing.js";

function makeBars(count: number, opts?: { stepMs?: number; startClose?: number; drift?: number; volScale?: number; changePointAt?: number }): DonchianBarInput[] {
  const stepMs = opts?.stepMs ?? 3_600_000;
  const baseTime = Date.UTC(2026, 0, 1, 0, 0, 0);
  const drift = opts?.drift ?? 0.002;
  const volScale = opts?.volScale ?? 0.008;
  let close = opts?.startClose ?? 100;
  const bars: DonchianBarInput[] = [];
  for (let i = 0; i < count; i++) {
    const mult = opts?.changePointAt !== undefined && i >= opts.changePointAt ? 6.0 : 1.0;
    const wave = (i % 2 === 0 ? 1 : -0.6) * volScale * mult;
    const prev = close;
    close = Math.max(1, prev * (1 + drift + wave));
    const high = Math.max(prev, close) * (1 + 0.003 * mult);
    const low = Math.min(prev, close) * (1 - 0.003 * mult);
    const openTime = baseTime + i * stepMs;
    bars.push({
      openTime,
      closeTime: openTime + stepMs - 1,
      open: prev,
      high,
      low,
      close,
      volume: 1000 + (i % 5) * 50,
      complete: true
    });
  }
  return bars;
}

describe("Next-Gen Module 1: Market Intelligence", () => {
  it("builds a causal market condition snapshot and preserves zero-lookahead on prefix truncation", () => {
    const full = makeBars(140, { drift: 0.003, volScale: 0.005 });
    const prefix = full.slice(0, 110);
    const nowAt110 = prefix[prefix.length - 1]!.closeTime! + 1000;

    // Pass full array with nowAt110 vs passing only prefix: causal market state must be identical
    const snapFromFullAt110 = buildNextGenMarketConditionSnapshot({
      symbol: "BTCUSDT",
      timeframe: "1h",
      candles: full,
      nowMs: nowAt110,
      biasesByTimeframe: { "4h": 1, "1d": 1 }
    });
    const snapFromPrefix = buildNextGenMarketConditionSnapshot({
      symbol: "BTCUSDT",
      timeframe: "1h",
      candles: prefix,
      nowMs: nowAt110,
      biasesByTimeframe: { "4h": 1, "1d": 1 }
    });

    expect(snapFromPrefix.dataBlocked).toBe(false);
    expect(snapFromPrefix.regime).toBe(snapFromFullAt110.regime);
    expect(snapFromPrefix.trendDirection).toBe(snapFromFullAt110.trendDirection);
    expect(snapFromPrefix.volatilityState).toBe(snapFromFullAt110.volatilityState);
    expect(snapFromPrefix.momentumState).toBe(snapFromFullAt110.momentumState);
    expect(snapFromPrefix.structureState).toBe(snapFromFullAt110.structureState);
    expect(snapFromPrefix.changePointWarning).toBe(snapFromFullAt110.changePointWarning);
    expect(snapFromPrefix.version).toBe("ng-market-intel-v1");
    expect(snapFromPrefix.higherTimeframeAgreement).toBe(1);
    expect(snapFromPrefix.timeframeDisagreement).toEqual([]);
  });

  it("blocks signal generation when candles are insufficient or stale", () => {
    const shortBars = makeBars(25);
    const nowMs = shortBars[shortBars.length - 1]!.closeTime! + 1000;
    const blockedShort = buildNextGenMarketConditionSnapshot({
      symbol: "ETHUSDT",
      timeframe: "1h",
      candles: shortBars,
      nowMs
    });
    expect(blockedShort.dataBlocked).toBe(true);
    expect(blockedShort.regime).toBe("UNCLASSIFIED");
    expect(blockedShort.structureState).toBe("INSUFFICIENT_DATA");

    const normalBars = makeBars(80);
    const staleNow = normalBars[normalBars.length - 1]!.closeTime! + 10 * 3_600_000;
    const blockedStale = buildNextGenMarketConditionSnapshot({
      symbol: "ETHUSDT",
      timeframe: "1h",
      candles: normalBars,
      nowMs: staleNow
    });
    expect(blockedStale.dataBlocked).toBe(true);
    expect(blockedStale.warnings.length).toBeGreaterThan(0);
  });

  it("propagates MTF disagreement and detects causal variance-ratio change points", () => {
    const bars = makeBars(100, { drift: 0.004, volScale: 0.004, changePointAt: 80 });
    const nowMs = bars[bars.length - 1]!.closeTime! + 1000;
    const snap = buildNextGenMarketConditionSnapshot({
      symbol: "SOLUSDT",
      timeframe: "1h",
      candles: bars,
      nowMs,
      biasesByTimeframe: { "4h": -1, "1d": -1 }
    });

    expect(snap.dataBlocked).toBe(false);
    expect(snap.changePointWarning).toBe(true);
    expect(snap.warnings).toContain("CAUSAL_CHANGE_POINT_DETECTED");
    expect(snap.timeframeDisagreement.length).toBeGreaterThan(0);
    expect(snap.warnings.some((w) => w.startsWith("MTF_DISAGREEMENT:"))).toBe(true);

    // Calm series should not trigger change point
    const calm = makeBars(80, { drift: 0.001, volScale: 0.004 }).map((b) => b.close);
    expect(detectCausalChangePoint(calm, 20)).toBe(false);
  });
});

describe("Next-Gen Module 2: Strategy Intelligence", () => {
  it("classifies regime compatibility and marks < 15 trades as INSUFFICIENT_EVIDENCE", () => {
    const trades = [
      ...Array.from({ length: 18 }, (_, i) => ({
        regime: "TREND_UP",
        netReturnR: i % 3 === 0 ? -0.5 : 0.9
      })),
      ...Array.from({ length: 16 }, () => ({
        regime: "TREND_DOWN",
        netReturnR: -0.35
      })),
      ...Array.from({ length: 8 }, () => ({
        regime: "RANGE",
        netReturnR: 0.4
      }))
    ];

    const compat = evaluateStrategyRegimeCompatibility({ trades });
    const trendUp = compat.find((c) => c.regime === "TREND_UP");
    const trendDown = compat.find((c) => c.regime === "TREND_DOWN");
    const range = compat.find((c) => c.regime === "RANGE");

    expect(trendUp?.status).toBe("SUPPORTED");
    expect(trendUp?.sampleSufficient).toBe(true);
    expect(trendUp?.ci95).not.toBeNull();
    expect(trendDown?.status).toBe("UNSUPPORTED");
    expect(range?.status).toBe("INSUFFICIENT_EVIDENCE");
    expect(range?.sampleSufficient).toBe(false);
  });

  it("assesses strategy selection intelligence without promoting or enabling execution", () => {
    const bars = makeBars(120, { drift: 0.003, volScale: 0.004 });
    const snap = buildNextGenMarketConditionSnapshot({
      symbol: "BTCUSDT",
      timeframe: "4h",
      candles: bars,
      nowMs: bars[bars.length - 1]!.closeTime! + 1000,
      biasesByTimeframe: { "1d": 1 }
    });

    const compat = evaluateStrategyRegimeCompatibility({
      summaries: [
        { regime: snap.regime, trades: 28, expectancyR: 0.22, profitFactor: 1.48, maxDrawdownPct: 11.2, winRate: 0.5, ci95: [0.02, 0.42] },
        { regime: "RANGE", trades: 10, expectancyR: -0.1, profitFactor: 0.85 }
      ]
    });

    const intel = assessStrategySelectionIntelligence({
      strategyId: "SQ-SWING-4H-DAILY-PULLBACK-V1",
      configHash: "08d640e0e5f9a97d",
      strategyStatus: "DISABLED",
      marketSnapshot: snap,
      regimeCompatibility: compat,
      setupValid: true,
      qualified: false
    });

    expect(intel.tradingExecution).toBe(false);
    expect(intel.autoPromotionAllowed).toBe(false);
    expect(intel.strategyStatus).toBe("DISABLED");
    expect(intel.currentRegimeCompatibility).toBe("SUPPORTED");
    expect(intel.blockingReasons).toContain("STRATEGY_DISABLED_NOT_PROMOTED");
  });
});
