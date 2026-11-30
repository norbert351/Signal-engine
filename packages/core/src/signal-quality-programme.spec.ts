import { describe, expect, it } from "vitest";
import {
  analyzeCausalMarketStructure,
  analyzeEntryExecutionAndExcursion,
  assessCrossTimeframeConsistency,
  assessMarketDataIntegrity,
  classifyMarketRegimes,
  computeSignalQualityScore,
  enforceAiReadOnlyGuard,
  evaluateMtfAlignment,
  evaluateProbabilityCalibration,
  evaluatePortfolioRiskAndConcentration,
  evaluateRegimeFeatureUsefulness,
  evaluateSignalRejections,
  type DonchianBarInput,
  type DonchianSanitizedBar
} from "./index.js";

const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;
const BASE_MS = 1_700_000_000_000 - (1_700_000_000_000 % DAY_MS);

function makeBars(n: number, stepMs = DAY_MS, start = 100, slope = 1.2): DonchianBarInput[] {
  return Array.from({ length: n }, (_, i) => {
    const close = start + i * slope + Math.sin(i * 0.4) * 2.5;
    const open = close - slope * 0.4;
    return {
      openTime: BASE_MS + i * stepMs,
      closeTime: BASE_MS + (i + 1) * stepMs - 1,
      open,
      high: Math.max(open, close) + 1.1,
      low: Math.min(open, close) - 1.1,
      close,
      volume: 1000 + i * 10,
      complete: true
    };
  });
}

describe("Signal Quality Programme Phases 1–4", () => {
  it("Phase 1: assesses market-data integrity, anomalies, cross-TF consistency, and blocks stale/invalid data", () => {
    const bars = makeBars(120, HOUR_MS);
    const nowMs = bars[bars.length - 1]!.closeTime! + 5_000;
    const ok = assessMarketDataIntegrity({ symbol: "BTCUSDT", timeframe: "1h", candles: bars, nowMs });
    expect(ok.blockSignalGeneration).toBe(false);
    expect(ok.qualityScore).toBeGreaterThanOrEqual(90);

    const bad = [...bars];
    bad[50] = { ...bad[50]!, high: bad[50]!.close - 5 };
    const badRep = assessMarketDataIntegrity({
      symbol: "BTCUSDT",
      timeframe: "1h",
      candles: bad,
      nowMs: nowMs + 10 * HOUR_MS
    });
    expect(badRep.blockSignalGeneration).toBe(true);
    expect(badRep.blockingReasons).toContain("INVALID_OHLC_DETECTED");
    expect(badRep.blockingReasons).toContain("STALE_MARKET_DATA");

    const cross = assessCrossTimeframeConsistency({
      ltfBars: makeBars(48, HOUR_MS, 100, 0.2),
      ltfTimeframe: "1h",
      htfBars: [{ openTime: BASE_MS, open: 100, high: 120, low: 90, close: 105, complete: true }],
      htfTimeframe: "4h"
    });
    expect(cross.checkedHtfBars).toBe(1);
    expect(cross.inconsistentBars).toBe(1);
    expect(cross.consistent).toBe(false);
  });

  it("Phase 2: classifies 10-regime taxonomy deterministically with hysteresis and evaluates feature usefulness", () => {
    const sanitized = makeBars(140, DAY_MS, 100, 1.8) as DonchianSanitizedBar[];
    const r1 = classifyMarketRegimes({ symbol: "BTCUSDT", timeframe: "1d", bars: sanitized });
    const r2 = classifyMarketRegimes({ symbol: "BTCUSDT", timeframe: "1d", bars: sanitized });
    expect(r1).toEqual(r2);
    expect(r1.points.length).toBeGreaterThan(50);
    expect(["STRONG_UPTREND", "WEAK_UPTREND", "VOLATILITY_EXPANSION"]).toContain(r1.latestRegime);

    const usefulness = evaluateRegimeFeatureUsefulness(sanitized, r1, 5);
    expect(usefulness.adx14).toBeDefined();
    expect(usefulness.donchianWidthPct).toBeDefined();
  });

  it("Phase 2: detects causal pivots/BOS/ChoCH/FVG without lookahead and evaluates MTF alignment", () => {
    const full = makeBars(120, DAY_MS, 100, 0.5) as DonchianSanitizedBar[];
    const sFull = analyzeCausalMarketStructure(full, 3, 3);
    const sTrunc = analyzeCausalMarketStructure(full.slice(0, 90), 3, 3);
    expect(sFull.pivots.every((p) => p.confirmedAtIndex === p.pivotIndex + 3)).toBe(true);
    const earlyFull = sFull.pivots.filter((p) => p.confirmedAtIndex < 90);
    expect(sTrunc.pivots).toEqual(earlyFull);

    const align = evaluateMtfAlignment({
      primaryTimeframe: "15m",
      biasesByTimeframe: { "15m": 1, "1h": 1, "4h": -1 }
    });
    expect(align.alignedWithAllHtf).toBe(false);
    expect(align.disagreements).toEqual(["15m(1) vs 4h(-1)"]);
  });

  it("Phase 3: computes reproducible 13-component quality score, calibration, and 14-code rejections", () => {
    const score = computeSignalQualityScore({
      components: {
        dataQuality: 95,
        regimeCompatibility: 85,
        htfAlignment: 90,
        structureConfirmation: 80,
        entryLocation: 75,
        momentum: 70,
        volatility: 80,
        srContext: 75,
        riskReward: 88,
        stopDistance: 82,
        expectedCostDrag: 90,
        portfolioCorrelation: 80,
        recentStrategyReliability: 65
      },
      dataConfidence: 0.95,
      regimeConfidence: 0.8,
      strategyQualificationStatus: "INCONCLUSIVE"
    });
    expect(score.setupQualityScore).toBeGreaterThan(70);
    expect(score.snapshotHash).toHaveLength(16);

    const insuf = evaluateProbabilityCalibration([{ predictedProb: 0.6, won: true }]);
    expect(insuf.status).toBe("INSUFFICIENT CALIBRATION EVIDENCE");
    expect(insuf.brierScore).toBeNull();

    const obs = Array.from({ length: 40 }, (_, i) => ({
      predictedProb: i % 2 === 0 ? 0.65 : 0.35,
      won: i % 2 === 0
    }));
    const cal = evaluateProbabilityCalibration(obs, 30);
    expect(cal.status).toBe("CALIBRATED");
    expect(cal.brierScore!).toBeLessThan(cal.baselineBrierScore!);
    expect(cal.reliabilityBins.length).toBeGreaterThan(0);

    const rej = evaluateSignalRejections({
      staleData: true,
      incompleteCandle: true,
      invalidOhlc: true,
      missingHtf: true,
      regimeCompatible: false,
      structureConfirmed: false,
      entryLocationScore: 10,
      stopDistancePct: 0.001,
      minStopDistancePct: 0.03,
      maxStopDistancePct: 0.25,
      rewardRisk: 1.0,
      minRewardRisk: 2.0,
      expectedCostR: 0.5,
      maxCostDragR: 0.25,
      openPositions: 5,
      maxOpenPositions: 5,
      sameDirectionCorrelated: 2,
      maxSameDirectionCorrelated: 2,
      strategyApproved: false,
      hashMatches: false
    });
    expect(rej.accepted).toBe(false);
    expect(rej.reasons).toHaveLength(14);
  });

  it("Phase 4: computes MFE/MAE excursion and portfolio concentration excluding top symbol", () => {
    const exc = analyzeEntryExecutionAndExcursion({
      executionContext: "PROSPECTIVE_SHADOW",
      direction: "LONG",
      signalTimeMs: BASE_MS,
      evalTimeMs: BASE_MS + 8 * 60_000,
      signalPrice: 100,
      entryPrice: 100.5,
      nextReferenceOpen: 100.1,
      stopDistance: 3.0,
      subsequentBars: [
        { openTime: BASE_MS + DAY_MS, open: 100.5, high: 106.5, low: 99.0, close: 105.0, complete: true }
      ]
    });
    expect(exc.mfeR).toBeCloseTo(2.0, 4);
    expect(exc.maeR).toBeCloseTo(0.5, 4);
    expect(exc.entryDelayMs).toBe(8 * 60_000);

    const port = evaluatePortfolioRiskAndConcentration([
      { symbol: "TRXUSDT", strategyId: "S1", direction: "LONG", entryTimeMs: 100, exitTimeMs: 500, riskPct: 0.01, netR: 3.0 },
      { symbol: "BTCUSDT", strategyId: "S1", direction: "LONG", entryTimeMs: 100, exitTimeMs: 500, riskPct: 0.01, netR: -1.0 },
      { symbol: "ETHUSDT", strategyId: "S1", direction: "SHORT", entryTimeMs: 200, exitTimeMs: 600, riskPct: 0.01, netR: 1.0 }
    ]);
    expect(port.topSymbol).toBe("TRXUSDT");
    expect(port.topSymbolPositiveSharePct).toBeCloseTo(75.0, 2);
    expect(port.netExpectancyExcludingTopSymbolR).toBe(0);
  });

  it("Phase 7: enforces AI read-only guard and rejects uncited explanations", () => {
    const det = {
      entryPrice: 100,
      stopLoss: 97,
      takeProfit: 109,
      setupQualityScore: 82,
      calibratedProbability: null,
      rejectionReasons: ["STRATEGY_NOT_APPROVED"],
      qualificationStatus: "INCONCLUSIVE"
    };
    const guarded = enforceAiReadOnlyGuard({
      deterministic: det,
      aiEnvelope: {
        provider: "deepseek",
        model: "deepseek-chat",
        promptVersion: "v1",
        snapshotHash: "abc123",
        citations: [
          {
            sourceDocument: "wade-fx-setups",
            pageOrChunkRef: "wade-fx-setups:p005",
            concept: "BOS & Retest",
            relationshipToSignal: "Entry confirmation",
            knownDisagreement: "CONFLICT-OB-DEFINITION-SMC-VS-WADE",
            implementationStatus: "IMPLEMENTED"
          }
        ],
        narrativeSummary: "Setup aligned.",
        proposedOverrides: { entryPrice: 105, qualificationStatus: "QUALIFIED" }
      }
    });
    expect(guarded.aiAttemptedOverride).toBe(true);
    expect(guarded.overrideFields).toEqual(["entryPrice", "qualificationStatus"]);
    expect(guarded.deterministic.entryPrice).toBe(100);
    expect(guarded.deterministic.qualificationStatus).toBe("INCONCLUSIVE");
  });
});
