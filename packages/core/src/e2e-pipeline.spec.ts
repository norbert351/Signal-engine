import { describe, expect, it } from "vitest";
import {
  assessSignalRisk,
  buildDeterministicMarketResearchFallback,
  buildMarketIntelligenceSnapshot,
  computeInitialRisk,
  computePositionSizing,
  evaluatePreSendGates,
  evaluateShadowLifecycle,
  evaluateSignalWithIntelligence,
  FROZEN_STRATEGY_ELIGIBILITY_REGISTRY,
  selectActionableSignal,
  simulateTradeOutcome,
  validateAiContextNote,
  validateSignalLevels,
  type Candle
} from "./index.js";

function makeCandles(count: number, startClose = 90_000, step = 100, completeLast = true): Candle[] {
  const baseOpen = Date.UTC(2026, 11, 1, 0, 0, 0);
  const stepMs = 3_600_000;
  return Array.from({ length: count }, (_, i) => {
    const c = startClose + i * step;
    const isLast = i === count - 1;
    return {
      openTime: baseOpen + i * stepMs,
      closeTime: baseOpen + (i + 1) * stepMs - 1,
      open: c - step * 0.4,
      high: c + 250,
      low: c - 200,
      close: c,
      volume: 1500 + i * 15,
      complete: isLast ? completeLast : true
    };
  });
}

describe("End-to-End Signal Pipeline, Quality, Risk & Outcome Tracking", () => {
  it("validates LONG and SHORT levels, hypothetical sizing, deterministic explanation, and AI fallback", () => {
    const entryCandles = makeCandles(80, 90_000, 80, true);
    const trendCandles = makeCandles(80, 88_000, 90, true);
    const snapshot = buildMarketIntelligenceSnapshot({
      symbol: "BTCUSDT",
      market: "crypto_perpetual",
      provider: "binance_usdm",
      snapshotTimestamp: entryCandles[entryCandles.length - 1]!.closeTime,
      primaryTimeframe: "1h",
      candlesByTimeframe: { "1h": entryCandles, "4h": trendCandles }
    });

    // Valid LONG candidate
    const longRisk = assessSignalRisk({
      direction: "LONG",
      entry: 96_000,
      stopLoss: 94_000,
      targets: [99_000, 102_000],
      timeframe: "1h",
      market: "crypto_perpetual",
      policy: { minimumRewardRisk: 1.2, maximumStopDistancePct: 5, maxTargets: 2 },
      dataQualityState: "HEALTHY"
    });
    expect(longRisk.valid).toBe(true);
    expect(longRisk.grossRewardRisk[0]).toBeGreaterThan(1.4);

    const longInit = computeInitialRisk({
      symbol: "BTCUSDT",
      direction: "LONG",
      entryPrice: 96_000,
      stopLossPrice: 94_000,
      targets: [99_000, 102_000],
      priceTickSize: 0.1
    });
    expect(longInit.valid).toBe(true);
    const sizing = computePositionSizing({
      initialRisk: longInit,
      precision: { symbol: "BTCUSDT", priceTickSize: 0.1, qtyStepSize: 0.001, minQty: 0.001, contractMultiplier: 1, market: "crypto_perpetual" },
      config: { mode: "FIXED_RISK_PCT", hypotheticalCapital: 10_000, riskPerTradePct: 1, maxPositionNotionalPct: 100 }
    });
    expect(sizing.valid).toBe(true);
    expect(sizing.actualUserAccountExposureKnown).toBe(false);
    expect(sizing.roundedQty).toBeGreaterThan(0);

    // Valid SHORT candidate
    const shortRisk = assessSignalRisk({
      direction: "SHORT",
      entry: 96_000,
      stopLoss: 98_000,
      targets: [92_000],
      timeframe: "4h",
      market: "crypto_perpetual",
      policy: { minimumRewardRisk: 1.2, maximumStopDistancePct: 5, maxTargets: 2 },
      dataQualityState: "HEALTHY"
    });
    expect(shortRisk.valid).toBe(true);

    // Invalid stop-loss / target orientation rejected
    expect(validateSignalLevels({ direction: "LONG", entry: 100, stopLoss: 105, targets: [110] }).valid).toBe(false);
    expect(validateSignalLevels({ direction: "SHORT", entry: 100, stopLoss: 95, targets: [90] }).valid).toBe(false);
    expect(validateSignalLevels({ direction: "LONG", entry: Number.NaN, stopLoss: 95, targets: [110] }).valid).toBe(false);

    // Intelligence evaluation + AI unavailable deterministic fallback + AI price hallucination guard
    const intel = evaluateSignalWithIntelligence({
      snapshot,
      strategyKey: "ema-trend-pullback",
      strategyVersion: 1,
      direction: "LONG",
      entry: 96_000,
      stopLoss: 94_000,
      targets: [99_000, 102_000],
      quantitativeValid: longRisk.valid,
      strategyEnabled: true,
      strategyApproved: true,
      instrumentAvailable: true
    });
    expect(intel.explanation.primaryRegime).toBeDefined();

    const fallback = buildDeterministicMarketResearchFallback({
      snapshotId: snapshot.snapshotId,
      snapshotTimestampIso: new Date().toISOString(),
      symbol: "BTCUSDT",
      primaryTimeframe: "1h",
      primaryRegime: intel.explanation.primaryRegime,
      directionalBias: snapshot.multiTimeframe.higherTimeframeBias,
      structuralAlignment: snapshot.multiTimeframe.structuralAlignment,
      dataQualityState: "HEALTHY",
      relevantLevels: { supports: [94_000], resistances: [99_000] },
      crossMarketObservations: [],
      verifiedEvents: [],
      newsArticles: [],
      marketConfidence: 0.7,
      keyDrivers: [],
      riskNotes: [],
      contradictoryEvidence: [],
      knowledgeCitations: []
    } as never);
    expect(fallback.market_summary.length).toBeGreaterThan(10);

    const hallucinated = validateAiContextNote("Buy at 120000 with target 150000", {
      entry: { price: 96_000 },
      stopLoss: 94_000,
      targets: [{ price: 99_000 }]
    } as never);
    expect(hallucinated).toBeUndefined();
  });

  it("blocks invalid/stale data, disabled/retired/insufficient-evidence strategies, and conflicting signals", () => {
    const entryCandles = makeCandles(80, 90_000, 80, false); // incomplete final candle
    const staleSnapshot = buildMarketIntelligenceSnapshot({
      symbol: "BTCUSDT",
      market: "crypto_perpetual",
      provider: "binance_usdm",
      snapshotTimestamp: new Date(Date.now() - 48 * 3_600_000),
      primaryTimeframe: "1h",
      candlesByTimeframe: { "1h": entryCandles, "4h": makeCandles(80, 88_000, 90, true) }
    });

    const staleEval = evaluateSignalWithIntelligence({
      snapshot: staleSnapshot,
      strategyKey: "ema-trend-pullback",
      strategyVersion: 1,
      direction: "LONG",
      entry: 96_000,
      stopLoss: 94_000,
      targets: [99_000],
      quantitativeValid: false, // incomplete candle -> invalid
      strategyEnabled: true,
      strategyApproved: true,
      instrumentAvailable: true
    });
    expect(staleEval.eligible).toBe(false);

    // Disabled strategy / unavailable instrument -> NO_TRADE
    const disabledEval = evaluateSignalWithIntelligence({
      snapshot: staleSnapshot,
      strategyKey: "ema-trend-pullback",
      strategyVersion: 1,
      direction: "LONG",
      entry: 96_000,
      stopLoss: 94_000,
      targets: [99_000],
      quantitativeValid: true,
      strategyEnabled: false,
      strategyApproved: false,
      instrumentAvailable: false
    });
    expect(disabledEval.eligible).toBe(false);

    // Retired & insufficient-evidence strategies blocked by authoritative registry
    const retiredId = Object.keys(FROZEN_STRATEGY_ELIGIBILITY_REGISTRY).find(
      (k) => FROZEN_STRATEGY_ELIGIBILITY_REGISTRY[k]?.qualificationStatus === "RETIRED"
    )!;
    const insufId = Object.keys(FROZEN_STRATEGY_ELIGIBILITY_REGISTRY).find(
      (k) => FROZEN_STRATEGY_ELIGIBILITY_REGISTRY[k]?.qualificationStatus === "INSUFFICIENT_EVIDENCE"
    )!;
    const sel = selectActionableSignal({
      symbol: "BTCUSDT",
      timeframe: "1h",
      currentRegime: "BULL_TREND",
      dataFresh: true,
      candidates: [
        {
          signal: {
            strategyId: retiredId,
            symbol: "BTCUSDT",
            timeframe: "1h",
            direction: "LONG",
            entry: 96_000,
            stopLoss: 94_000,
            targets: [99_000],
            confidence: 0.8
          } as never,
          qualificationStatus: "QUALIFIED",
          suitableRegimes: ["BULL_TREND"],
          historicalExpectancyR: 0.5,
          historicalOosPf: 1.5,
          clusterCiLowerR: 0.1
        },
        {
          signal: {
            strategyId: insufId,
            symbol: "ETHUSDT",
            timeframe: "4h",
            direction: "SHORT",
            entry: 3_200,
            stopLoss: 3_300,
            targets: [3_000],
            confidence: 0.7
          } as never,
          qualificationStatus: "QUALIFIED",
          suitableRegimes: ["BULL_TREND"],
          historicalExpectancyR: 0.4,
          historicalOosPf: 1.4,
          clusterCiLowerR: 0.05
        }
      ]
    });
    expect(sel.decision).toBe("NO_TRADE");
    expect(sel.selectedSignal).toBeNull();

    // Conflicting pre-send gate check (paused delivery + duplicate)
    const gate = evaluatePreSendGates({
      signal: {
        signalId: "sig-e2e-1",
        strategyId: retiredId,
        strategyTier: "SHADOW",
        symbol: "BTCUSDT",
        timeframe: "1h",
        direction: "LONG",
        entry: { price: 96_000 },
        stopLoss: 94_000,
        targets: [{ price: 99_000 }],
        rewardRisk: 1.5,
        riskPctOfPrice: 2.08
      } as never,
      symbolFresh: true,
      htfFresh: true,
      duplicateExists: true,
      deliveryPaused: true,
      systemHealthStatus: "ok",
      openSignalCount: 0,
      sameDirectionHighCorrCount: 0,
      currentPrice: 96_000,
      now: new Date()
    } as never);
    expect(gate.allowed).toBe(false);
    expect(gate.reasonCodes).toContain("TIER_NOT_SENDABLE");
    expect(gate.reasonCodes).toContain("DUPLICATE_SIGNAL");
    expect(gate.reasonCodes).toContain("DELIVERY_PAUSED");
  });

  it("tracks signal lifecycle and MFE/MAE outcome without look-ahead bias", () => {
    const evaluatedAt = Date.UTC(2026, 11, 1, 1, 0, 0);
    const expiresAt = Date.UTC(2026, 11, 1, 12, 0, 0);
    const futureCandles: Candle[] = [
      // Past/current candle before evaluatedAt must be ignored (no look-ahead)
      {
        openTime: Date.UTC(2026, 11, 1, 0, 0, 0),
        closeTime: Date.UTC(2026, 11, 1, 0, 59, 59),
        open: 95_000,
        high: 105_000,
        low: 80_000,
        close: 96_000,
        volume: 1000,
        complete: true
      },
      // Next closed candle after evaluatedAt hits TP1 (99_000) cleanly
      {
        openTime: Date.UTC(2026, 11, 1, 1, 0, 0),
        closeTime: Date.UTC(2026, 11, 1, 1, 59, 59),
        open: 96_100,
        high: 99_500,
        low: 95_500,
        close: 99_200,
        volume: 1200,
        complete: true
      }
    ];

    const lifecycle = evaluateShadowLifecycle({
      direction: "LONG",
      entry: 96_000,
      stopLoss: 94_000,
      targets: [99_000],
      evaluatedAt,
      expiresAt,
      subsequentCandles: futureCandles
    });
    expect(lifecycle.status).toBe("TARGET_1_HIT");
    expect(lifecycle.resolved).toBe(true);
    expect(lifecycle.mfePct).toBeGreaterThan(0);
    expect(lifecycle.netR).toBeGreaterThan(1.0);
    expect(lifecycle.transitions.some((t) => t.toState === "TARGET_1_HIT")).toBe(true);
  });
});
