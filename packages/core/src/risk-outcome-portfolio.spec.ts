import { describe, expect, it } from "vitest";
import {
  buildAuditableRiskAssessment,
  computeInitialRisk,
  computePositionSizing,
  computeTradeCostBreakdown,
  COST_MODELS,
  evaluatePortfolioRiskLimits,
  simulateChronologicalPortfolio,
  simulateTradeOutcome,
  type Candle
} from "./index.js";

function bar(openTime: number, open: number, high: number, low: number, close: number, stepMs = 3_600_000): Candle {
  return { openTime, closeTime: openTime + stepMs - 1, open, high, low, close, volume: 100, complete: true };
}

describe("Stage 1-4 & 6: Trade Outcome, Cost Model, Risk Engine & Chronological Portfolio", () => {
  const t0 = Date.UTC(2026, 0, 1, 0, 0, 0);
  const h = 3_600_000;

  it("verifies LONG and SHORT symmetry on TP and SL with deterministic R multiples", () => {
    const longWin = simulateTradeOutcome({
      symbol: "BTCUSDT",
      direction: "LONG",
      entry: 100,
      stopLoss: 98,
      targets: [104],
      evaluatedAt: t0,
      expiresAt: t0 + 10 * h,
      costModel: COST_MODELS["cost-v0-zero"],
      subsequentCandles: [bar(t0 + 1, 100, 104.5, 99.5, 103)]
    });
    const shortWin = simulateTradeOutcome({
      symbol: "BTCUSDT",
      direction: "SHORT",
      entry: 100,
      stopLoss: 102,
      targets: [96],
      evaluatedAt: t0,
      expiresAt: t0 + 10 * h,
      costModel: COST_MODELS["cost-v0-zero"],
      subsequentCandles: [bar(t0 + 1, 100, 100.5, 95.5, 97)]
    });
    expect(longWin.status).toBe("TARGET_1_HIT");
    expect(shortWin.status).toBe("TARGET_1_HIT");
    expect(longWin.realizedR).toBe(2);
    expect(shortWin.realizedR).toBe(2);

    const longLoss = simulateTradeOutcome({
      symbol: "BTCUSDT",
      direction: "LONG",
      entry: 100,
      stopLoss: 98,
      targets: [104],
      evaluatedAt: t0,
      expiresAt: t0 + 10 * h,
      costModel: COST_MODELS["cost-v0-zero"],
      subsequentCandles: [bar(t0 + 1, 100, 100.5, 97.5, 98.5)]
    });
    const shortLoss = simulateTradeOutcome({
      symbol: "BTCUSDT",
      direction: "SHORT",
      entry: 100,
      stopLoss: 102,
      targets: [96],
      evaluatedAt: t0,
      expiresAt: t0 + 10 * h,
      costModel: COST_MODELS["cost-v0-zero"],
      subsequentCandles: [bar(t0 + 1, 100, 102.5, 99.5, 101.5)]
    });
    expect(longLoss.status).toBe("STOP_LOSS_HIT");
    expect(shortLoss.status).toBe("STOP_LOSS_HIT");
    expect(longLoss.realizedR).toBe(-1);
    expect(shortLoss.realizedR).toBe(-1);
  });

  it("rejects invalid prices, zero/negative risk distance, and wrong-side targets", () => {
    const zeroRisk = simulateTradeOutcome({
      direction: "LONG",
      entry: 100,
      stopLoss: 100,
      targets: [104],
      evaluatedAt: t0,
      expiresAt: t0 + 10 * h,
      subsequentCandles: []
    });
    expect(zeroRisk.valid).toBe(false);
    expect(zeroRisk.status).toBe("REJECTED_INVALID_SETUP");

    const badTarget = simulateTradeOutcome({
      direction: "SHORT",
      entry: 100,
      stopLoss: 102,
      targets: [101],
      evaluatedAt: t0,
      expiresAt: t0 + 10 * h,
      subsequentCandles: []
    });
    expect(badTarget.valid).toBe(false);
  });

  it("handles gap through stop, gap through target, and conservative target cap", () => {
    const gapStop = simulateTradeOutcome({
      direction: "LONG",
      entry: 100,
      stopLoss: 98,
      targets: [104],
      evaluatedAt: t0,
      expiresAt: t0 + 10 * h,
      costModel: COST_MODELS["cost-v0-zero"],
      subsequentCandles: [bar(t0 + 1, 95, 96, 94.5, 95.5)]
    });
    expect(gapStop.exitPrice).toBe(95);
    expect(gapStop.realizedR).toBe(-2.5);
    expect(gapStop.exitLegs[0]?.fillType).toBe("GAP_STOP");

    const gapTargetRealistic = simulateTradeOutcome({
      direction: "LONG",
      entry: 100,
      stopLoss: 98,
      targets: [104],
      evaluatedAt: t0,
      expiresAt: t0 + 10 * h,
      costModel: COST_MODELS["cost-v0-zero"],
      gapPolicy: "REALISTIC_OPEN",
      subsequentCandles: [bar(t0 + 1, 106, 107, 105, 106.5)]
    });
    expect(gapTargetRealistic.exitPrice).toBe(106);

    const gapTargetCapped = simulateTradeOutcome({
      direction: "LONG",
      entry: 100,
      stopLoss: 98,
      targets: [104],
      evaluatedAt: t0,
      expiresAt: t0 + 10 * h,
      costModel: COST_MODELS["cost-v0-zero"],
      gapPolicy: "CONSERVATIVE_CAP_TARGET",
      subsequentCandles: [bar(t0 + 1, 106, 107, 105, 106.5)]
    });
    expect(gapTargetCapped.exitPrice).toBe(104);
  });

  it("handles intrabar SL+TP collisions via AMBIGUOUS, LTF resolution, and CONSERVATIVE_STOP_FIRST", () => {
    const collisionBar = bar(t0 + 1, 100, 105, 97, 101);
    const amb = simulateTradeOutcome({
      direction: "LONG",
      entry: 100,
      stopLoss: 98,
      targets: [104],
      evaluatedAt: t0,
      expiresAt: t0 + 10 * h,
      subsequentCandles: [collisionBar]
    });
    expect(amb.status).toBe("AMBIGUOUS_INTRABAR");
    expect(amb.ambiguous).toBe(true);
    expect(amb.resolved).toBe(false);

    const ltfResolved = simulateTradeOutcome({
      direction: "LONG",
      entry: 100,
      stopLoss: 98,
      targets: [104],
      evaluatedAt: t0,
      expiresAt: t0 + 10 * h,
      costModel: COST_MODELS["cost-v0-zero"],
      subsequentCandles: [collisionBar],
      lowerTimeframeCandles: [
        bar(t0 + 1, 100, 105, 99, 104.5, 900_000),
        bar(t0 + 1 + 900_000, 104.5, 104.5, 97, 98, 900_000)
      ]
    });
    expect(ltfResolved.status).toBe("TARGET_1_HIT");
    expect(ltfResolved.resolved).toBe(true);
    expect(ltfResolved.ltfResolvedCollisions).toBe(1);

    const stopFirst = simulateTradeOutcome({
      direction: "LONG",
      entry: 100,
      stopLoss: 98,
      targets: [104],
      evaluatedAt: t0,
      expiresAt: t0 + 10 * h,
      intrabarPolicy: "CONSERVATIVE_STOP_FIRST",
      subsequentCandles: [collisionBar]
    });
    expect(stopFirst.status).toBe("STOP_LOSS_HIT");
    expect(stopFirst.resolved).toBe(true);
  });

  it("accounts for partial exits, blended R, remaining open leg, duplicate & missing candles, and MAE/MFE", () => {
    const partialStop = simulateTradeOutcome({
      symbol: "SOLUSDT",
      direction: "LONG",
      entry: 100,
      stopLoss: 98,
      targets: [104, 108],
      evaluatedAt: t0,
      expiresAt: t0 + 10 * h,
      expectedBarMs: h,
      costModel: COST_MODELS["cost-v1-10bps"],
      subsequentCandles: [
        bar(t0 + 1, 100, 104.5, 99, 103),
        bar(t0 + 1, 100, 104.5, 99, 103), // duplicate ignored
        bar(t0 + 1 + 3 * h, 103, 103.5, 97.5, 98) // missing gap detected
      ]
    });
    expect(partialStop.status).toBe("TP1_THEN_STOP_LOSS");
    expect(partialStop.resolved).toBe(true);
    expect(partialStop.duplicateCandlesIgnored).toBe(1);
    expect(partialStop.missingCandleGapsDetected).toBe(1);
    expect(partialStop.exitLegs).toHaveLength(2);
    // 50% at +4% (+2R) + 50% at -2% (-1R) = +1.0% gross = +0.5R
    expect(partialStop.grossReturnPct).toBeCloseTo(1.0, 2);
    expect(partialStop.realizedR).toBeCloseTo(0.5, 2);
    expect(partialStop.excursion.mfeR).toBeCloseTo(2.25, 2);
    expect(partialStop.excursion.maeR).toBeCloseTo(1.25, 2);

    const partialOpen = simulateTradeOutcome({
      direction: "LONG",
      entry: 100,
      stopLoss: 98,
      targets: [104, 108],
      evaluatedAt: t0,
      expiresAt: t0 + 10 * h,
      subsequentCandles: [bar(t0 + 1, 100, 104.5, 99.5, 103)]
    });
    expect(partialOpen.status).toBe("PARTIAL_OPEN");
    expect(partialOpen.resolved).toBe(false);
    expect(partialOpen.remainingAllocationPct).toBe(50);
  });

  it("computes liquidity-tiered costs, funding, auditable risk sizing, and portfolio limits", () => {
    const btcCost = computeTradeCostBreakdown({
      costModel: COST_MODELS["cost-v2-tiered"]!,
      symbol: "BTCUSDT",
      direction: "LONG",
      holdingHours: 16
    });
    const suiCost = computeTradeCostBreakdown({
      costModel: COST_MODELS["cost-v2-tiered"]!,
      symbol: "SUIUSDT",
      direction: "LONG",
      holdingHours: 16
    });
    expect(suiCost.totalCostPct).toBeGreaterThan(btcCost.totalCostPct);

    const ir = computeInitialRisk({
      symbol: "BTCUSDT",
      direction: "LONG",
      entryPrice: 50000,
      stopLossPrice: 49000,
      targets: [52000, 54000],
      atr: 500,
      priceTickSize: 0.1
    });
    expect(ir.valid).toBe(true);
    expect(ir.stopDistancePct).toBe(2);
    expect(ir.riskRelativeToAtr).toBe(2);

    const sizing = computePositionSizing({
      initialRisk: ir,
      precision: { symbol: "BTCUSDT", priceTickSize: 0.1, qtyStepSize: 0.001, minQty: 0.001, contractMultiplier: 1, market: "crypto_perpetual" },
      config: { mode: "FIXED_RISK_PCT", hypotheticalCapital: 10000, riskPerTradePct: 1, maxPositionNotionalPct: 50 }
    });
    expect(sizing.valid).toBe(true);
    expect(sizing.theoreticalRiskAmount).toBe(100);
    expect(sizing.roundedQty).toBe(0.1);
    expect(sizing.actualUserAccountExposureKnown).toBe(false);

    const audit = buildAuditableRiskAssessment({
      initialRiskInput: { symbol: "BTCUSDT", direction: "LONG", entryPrice: 50000, stopLossPrice: 49000, targets: [52000] },
      precision: { symbol: "BTCUSDT", priceTickSize: 0.1, qtyStepSize: 0.001, minQty: 0.001, contractMultiplier: 1, market: "crypto_perpetual" },
      sizingConfig: { mode: "FIXED_RISK_PCT", hypotheticalCapital: 10000, riskPerTradePct: 1, maxPositionNotionalPct: 50 },
      openPositions: [{ symbol: "ETHUSDT", direction: "LONG", notionalPctOfCapital: 40, riskPctOfCapital: 1 }],
      currentDrawdownPct: 5
    });
    expect(audit.configHash.length).toBeGreaterThanOrEqual(8);
    expect(audit.actualUserAccountExposureKnown).toBe(false);

    const limits = evaluatePortfolioRiskLimits({
      candidate: { symbol: "BTCUSDT", direction: "LONG", notionalPctOfCapital: 50, riskPctOfCapital: 1 },
      openPositions: [{ symbol: "ETHUSDT", direction: "LONG", notionalPctOfCapital: 60, riskPctOfCapital: 1 }],
      currentDrawdownPct: 5
    });
    expect(limits.allowed).toBe(false);
  });

  it("simulates chronological portfolio equity, concurrency caps, and drawdown attribution", () => {
    const trades = [
      { id: "t1", symbol: "BTCUSDT", strategyKey: "s1", timeframe: "1h", direction: "LONG" as const, entryTimestamp: t0, exitTimestamp: t0 + 3 * h, grossReturnPct: -2, netReturnPct: -2.1, realizedR: -1, netR: -1.05, resolved: true, ambiguous: false },
      { id: "t2", symbol: "ETHUSDT", strategyKey: "s1", timeframe: "1h", direction: "LONG" as const, entryTimestamp: t0 + h, exitTimestamp: t0 + 4 * h, grossReturnPct: -2, netReturnPct: -2.1, realizedR: -1, netR: -1.05, resolved: true, ambiguous: false },
      { id: "t3", symbol: "BTCUSDT", strategyKey: "s1", timeframe: "1h", direction: "LONG" as const, entryTimestamp: t0 + 5 * h, exitTimestamp: t0 + 8 * h, grossReturnPct: 6, netReturnPct: 5.9, realizedR: 3, netR: 2.95, resolved: true, ambiguous: false }
    ];

    const cap1 = simulateChronologicalPortfolio(trades, {
      initialCapital: 10000,
      riskPerTradePct: 1,
      maxConcurrentPositions: 1,
      onePerSymbol: true
    });
    expect(cap1.acceptedPositions).toBe(2);
    expect(cap1.rejectedSignals).toBe(1);
    expect(cap1.opportunityLossR).toBeCloseTo(-1.05, 2);
    expect(cap1.drawdown.drawdownEvents.length).toBeGreaterThanOrEqual(1);
    expect(cap1.actualUserAccountExposureKnown).toBe(false);

    // Consecutive-loss cooldown (Freqtrade StoplossGuard pattern)
    const cooldownTrades = [
      { id: "c1", symbol: "BTCUSDT", strategyKey: "s1", timeframe: "1h", direction: "SHORT" as const, entryTimestamp: t0, exitTimestamp: t0 + h, grossReturnPct: -2, netReturnPct: -2.1, realizedR: -1, netR: -1.05, resolved: true, ambiguous: false },
      { id: "c2", symbol: "BTCUSDT", strategyKey: "s1", timeframe: "1h", direction: "SHORT" as const, entryTimestamp: t0 + 2 * h, exitTimestamp: t0 + 3 * h, grossReturnPct: -2, netReturnPct: -2.1, realizedR: -1, netR: -1.05, resolved: true, ambiguous: false },
      { id: "c3", symbol: "BTCUSDT", strategyKey: "s1", timeframe: "1h", direction: "SHORT" as const, entryTimestamp: t0 + 4 * h, exitTimestamp: t0 + 5 * h, grossReturnPct: -2, netReturnPct: -2.1, realizedR: -1, netR: -1.05, resolved: true, ambiguous: false },
      { id: "c4", symbol: "BTCUSDT", strategyKey: "s1", timeframe: "1h", direction: "SHORT" as const, entryTimestamp: t0 + 20 * h, exitTimestamp: t0 + 22 * h, grossReturnPct: 4, netReturnPct: 3.9, realizedR: 2, netR: 1.95, resolved: true, ambiguous: false }
    ];
    const guarded = simulateChronologicalPortfolio(cooldownTrades, {
      initialCapital: 10000,
      riskPerTradePct: 1,
      maxConcurrentPositions: null,
      onePerSymbol: true,
      cooldownAfterConsecutiveLosses: 2,
      cooldownDurationMs: 10 * h
    });
    expect(guarded.acceptedPositions).toBe(3); // c1, c2 accepted; c3 rejected during 10h cooldown; c4 accepted after cooldown
    expect(guarded.rejectedTrades[0]?.id).toBe("c3");
  });
});
