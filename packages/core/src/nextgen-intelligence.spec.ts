import { describe, expect, it } from "vitest";
import {
  buildNextGenMarketConditionSnapshot,
  detectCausalChangePoint
} from "./nextgen-market-intelligence.js";
import {
  assessStrategySelectionIntelligence,
  evaluateStrategyRegimeCompatibility
} from "./nextgen-strategy-intelligence.js";
import {
  buildNextGenSignalIntelligence,
  computeRollingReturnCorrelation,
  computeTimestampedRollingCorrelation,
  detectCalibrationDrift,
  evaluateHypotheticalPortfolioAdvisory,
  evaluateSignalFeatureDiagnostics
} from "./nextgen-signal-portfolio-intel.js";
import {
  buildGroundedResearchExplanation,
  buildLearningOutcomeEvidence,
  detectStrategyDegradation
} from "./nextgen-continuous-validation.js";
import { computeSignalQualityScore } from "./signal-quality-engine.js";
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

describe("Next-Gen Module 3: Signal Quality & Portfolio Risk", () => {
  it("evaluates feature predictive usefulness, filter attribution, and redundancy", () => {
    const samples = Array.from({ length: 24 }, (_, i) => {
      const fGood = i / 24;
      const fClone = fGood * 2 + 0.01;
      const accepted = i >= 8;
      return {
        featureValues: { htfScore: fGood, htfClone: fClone },
        netReturnR: fGood > 0.5 ? 1.1 : -0.7,
        accepted
      };
    });

    const diag = evaluateSignalFeatureDiagnostics(samples);
    expect(diag.sampleCount).toBe(24);
    expect(diag.filterNetLiftR).toBeGreaterThan(0);
    expect(diag.features.find((f) => f.feature === "htfScore")?.usefulness).toBe("USEFUL");
    expect(diag.redundantPairs.length).toBe(1);
  });

  it("guards calibration drift on small samples and detects Brier/ECE drift on sufficient samples", () => {
    const small = Array.from({ length: 12 }, () => ({ predictedProb: 0.6, won: true }));
    const insuff = detectCalibrationDrift({ validationObservations: small, oosObservations: small });
    expect(insuff.status).toBe("INSUFFICIENT CALIBRATION EVIDENCE");
    expect(insuff.driftDetected).toBe(false);

    const valObs = Array.from({ length: 40 }, (_, i) => ({
      predictedProb: 0.7,
      won: i % 10 < 7
    }));
    const oosDrifted = Array.from({ length: 40 }, (_, i) => ({
      predictedProb: 0.75,
      won: i % 4 === 0
    }));
    const drifted = detectCalibrationDrift({ validationObservations: valObs, oosObservations: oosDrifted });
    expect(drifted.status).toBe("DRIFT_DETECTED");
    expect(drifted.driftDetected).toBe(true);
    expect((drifted.brierDrift ?? 0) > 0.03).toBe(true);
  });

  it("builds hypothetical portfolio advisory and unified NextGenSignalIntelligence", () => {
    const corr = computeRollingReturnCorrelation([1, 2, 3, 4, 5, 6], [2, 4, 6, 8, 10, 12], 6);
    expect(corr).toBe(1);

    const advisory = evaluateHypotheticalPortfolioAdvisory({
      trades: [
        { symbol: "BTCUSDT", strategyId: "S1", direction: "LONG", entryTimeMs: 1000, exitTimeMs: 5000, riskPct: 0.01, netR: 1.5 },
        { symbol: "ETHUSDT", strategyId: "S1", direction: "LONG", entryTimeMs: 2000, exitTimeMs: 6000, riskPct: 0.01, netR: -0.5 }
      ],
      activePositions: [
        { symbol: "BTCUSDT", strategyId: "S1", direction: "LONG", regime: "TREND_UP", timeframe: "4h" },
        { symbol: "ETHUSDT", strategyId: "S1", direction: "LONG", regime: "TREND_UP", timeframe: "4h" },
        { symbol: "SOLUSDT", strategyId: "S1", direction: "LONG", regime: "TREND_UP", timeframe: "4h" }
      ]
    });

    expect(advisory.hypotheticalOnly).toBe(true);
    expect(advisory.actualAccountExposureKnown).toBe(false);
    expect(advisory.concentrationWarnings.some((w) => w.startsWith("DIRECTIONAL_CONCENTRATION:"))).toBe(true);

    const bars = makeBars(110, { drift: 0.002, volScale: 0.004 });
    const marketSnapshot = buildNextGenMarketConditionSnapshot({
      symbol: "BTCUSDT",
      timeframe: "4h",
      candles: bars,
      nowMs: bars[bars.length - 1]!.closeTime! + 1000
    });
    const compat = evaluateStrategyRegimeCompatibility({
      summaries: [{ regime: marketSnapshot.regime, trades: 20, expectancyR: 0.15, profitFactor: 1.3 }]
    });
    const strategyIntelligence = assessStrategySelectionIntelligence({
      strategyId: "SQ-SWING-4H-DAILY-PULLBACK-V1",
      configHash: "08d640e0e5f9a97d",
      strategyStatus: "DISABLED",
      marketSnapshot,
      regimeCompatibility: compat,
      setupValid: true,
      qualified: false
    });
    const signalQuality = computeSignalQualityScore({
      components: {
        dataQuality: 90,
        regimeCompatibility: 80,
        htfAlignment: 75,
        structureConfirmation: 70,
        entryLocation: 70,
        momentum: 65,
        volatility: 60,
        srContext: 65,
        riskReward: 80,
        stopDistance: 75,
        expectedCostDrag: 85,
        portfolioCorrelation: 60,
        recentStrategyReliability: 50
      },
      dataConfidence: 0.9,
      regimeConfidence: 0.8,
      strategyQualificationStatus: "DISABLED"
    });

    const unified = buildNextGenSignalIntelligence({
      marketSnapshot,
      strategyIntelligence,
      signalQuality,
      portfolioAdvisory: advisory
    });

    expect(unified.tradingExecution).toBe(false);
    expect(unified.hypotheticalOnly).toBe(true);
    expect(unified.overallAdvisoryState).toBe("BLOCKED");
  });
});

describe("Next-Gen Module 4: Continuous Validation & AI/KB Guard", () => {
  it("classifies strategy degradation across INSUFFICIENT, HEALTHY, and CRITICAL states", () => {
    const insuff = detectStrategyDegradation({
      strategyId: "S1",
      configHash: "abc123",
      rollingReturnsR: [0.5, -0.2, 0.3],
      rollingDrawdownPct: 4,
      dataQualityScore: 95
    });
    expect(insuff.severity).toBe("INSUFFICIENT");
    expect(insuff.autoRetrainAllowed).toBe(false);

    const crit = detectStrategyDegradation({
      strategyId: "S2",
      configHash: "def456",
      rollingReturnsR: Array.from({ length: 35 }, () => -0.25),
      rollingDrawdownPct: 28,
      dataQualityScore: 92
    });
    expect(crit.severity).toBe("CRITICAL");
    expect(crit.recommendedAction).toBe("KEEP_DISABLED");
    expect(crit.autoPromotionAllowed).toBe(false);
  });

  it("records learning evidence without auto-retraining and enforces AI read-only citation guard", () => {
    const bars = makeBars(110, { drift: 0.002, volScale: 0.004 });
    const marketSnapshot = buildNextGenMarketConditionSnapshot({
      symbol: "BTCUSDT",
      timeframe: "1d",
      candles: bars,
      nowMs: bars[bars.length - 1]!.closeTime! + 1000
    });
    const compat = evaluateStrategyRegimeCompatibility({
      summaries: [{ regime: marketSnapshot.regime, trades: 22, expectancyR: 0.12, profitFactor: 1.25 }]
    });
    const strategyIntelligence = assessStrategySelectionIntelligence({
      strategyId: "NX-SWING-1D-DONCHIAN-TREND-V1",
      configHash: "6c454019d7daddf2",
      strategyStatus: "DISABLED",
      marketSnapshot,
      regimeCompatibility: compat,
      setupValid: true,
      qualified: false
    });

    const ev = buildLearningOutcomeEvidence({
      evidenceId: "ev-1",
      recordedAt: new Date().toISOString(),
      symbol: "BTCUSDT",
      timeframe: "1d",
      marketSnapshot,
      strategyIntelligence,
      netReturnR: 1.4,
      mfeR: 2.1,
      maeR: 0.4,
      costBps: 20,
      predictedProb: 0.54
    });
    expect(ev.autoRetrainAllowed).toBe(false);
    expect(ev.realized.won).toBe(true);

    const guarded = buildGroundedResearchExplanation({
      deterministic: {
        entryPrice: 90000,
        stopLoss: 88200,
        takeProfit: 93600,
        setupQualityScore: 72,
        calibratedProbability: 0.54,
        rejectionReasons: [],
        qualificationStatus: "DISABLED"
      },
      citations: [
        {
          sourceDocument: "docs/next-research/11-track-b-swing-evaluation.md",
          pageOrChunkRef: "sec-4",
          concept: "Donchian 20/10 Trend",
          relationshipToSignal: "Matches frozen specification",
          knownDisagreement: null,
          implementationStatus: "IMPLEMENTED"
        }
      ],
      narrativeSummary: "Trend continuation context with frozen risk parameters.",
      snapshotHash: "6c454019d7daddf2",
      proposedOverrides: { entryPrice: 90500 }
    });
    expect(guarded.safe).toBe(true);
    expect(guarded.aiAttemptedOverride).toBe(true);
    expect(guarded.deterministic.entryPrice).toBe(90000);
  });
});

describe("Independent Audit Regression Coverage", () => {
  it("enforces strict full-snapshot prefix invariance even under future price & volume spikes", () => {
    const full = makeBars(140, { drift: 0.003, volScale: 0.005 });
    // Inject extreme future spikes after bar 110
    for (let i = 110; i < full.length; i++) {
      full[i] = {
        ...full[i]!,
        high: full[i]!.high * 25,
        close: full[i]!.close * 10,
        volume: full[i]!.volume * 100
      };
    }
    const prefix = full.slice(0, 110);
    const nowAt110 = prefix[prefix.length - 1]!.closeTime! + 1000;

    const snapFromFull = buildNextGenMarketConditionSnapshot({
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

    expect(snapFromPrefix).toEqual(snapFromFull);
  });

  it("handles duplicate timestamps, out-of-order bars, and incomplete candles safely", () => {
    const base = makeBars(105, { drift: 0.001, volScale: 0.004 });
    const nowMs = base[base.length - 1]!.closeTime! + 1000;
    const dup = base[50]!;
    const outOfOrder = [base[0]!, base[2]!, base[1]!, ...base.slice(3), dup, { ...base[104]!, complete: false }];
    const snap = buildNextGenMarketConditionSnapshot({
      symbol: "ETHUSDT",
      timeframe: "1h",
      candles: outOfOrder,
      nowMs
    });
    expect(snap.version).toBe("ng-market-intel-v1");
  });

  it("aligns rolling return correlation strictly by timestamp intersection", () => {
    const a = [
      { timestamp: 1000, returnVal: 0.1 },
      { timestamp: 2000, returnVal: 0.2 },
      { timestamp: 3000, returnVal: 99.0 }, // missing in B
      { timestamp: 4000, returnVal: 0.3 },
      { timestamp: 5000, returnVal: 0.4 },
      { timestamp: 6000, returnVal: 0.5 }
    ];
    const b = [
      { timestamp: 1000, returnVal: 0.2 },
      { timestamp: 2000, returnVal: 0.4 },
      { timestamp: 4000, returnVal: 0.6 },
      { timestamp: 5000, returnVal: 0.8 },
      { timestamp: 6000, returnVal: 1.0 }
    ];
    const res = computeTimestampedRollingCorrelation(a, b, 20, 5);
    expect(res.alignedObservations).toBe(5);
    expect(res.correlation).toBe(1);
  });

  it("distinguishes INSUFFICIENT (<30), NO_PROVEN_EDGE, and PROVEN_EDGE_DEGRADED in TS", () => {
    const under30 = detectStrategyDegradation({
      strategyId: "NX-SWING-1D-PULLBACK-SWING-V1",
      configHash: "c41a6ddad4a03483",
      rollingReturnsR: Array.from({ length: 28 }, () => 0.1),
      rollingDrawdownPct: 8,
      dataQualityScore: 95,
      previouslyQualified: false
    });
    expect(under30.severity).toBe("INSUFFICIENT");
    expect(under30.edgeHistoryState).toBe("INSUFFICIENT_EVIDENCE");
    expect(under30.minRequiredSamples).toBe(30);

    const neverQual = detectStrategyDegradation({
      strategyId: "SQ-INTRA-1H-BOS-RETEST-V1",
      configHash: "acab8c2a8f9d512e",
      rollingReturnsR: Array.from({ length: 35 }, () => -0.2),
      rollingDrawdownPct: 30,
      dataQualityScore: 95,
      previouslyQualified: false
    });
    expect(neverQual.severity).toBe("CRITICAL");
    expect(neverQual.edgeHistoryState).toBe("NO_PROVEN_EDGE");
    expect(neverQual.triggers).toContain("NEVER_QUALIFIED");

    const provenDecayed = detectStrategyDegradation({
      strategyId: "PROVEN-TEST",
      configHash: "deadbeef",
      rollingReturnsR: Array.from({ length: 35 }, () => -0.15),
      rollingDrawdownPct: 18,
      dataQualityScore: 95,
      previouslyQualified: true,
      baselineExpectancyR: 0.25
    });
    expect(provenDecayed.severity).toBe("CRITICAL");
    expect(provenDecayed.edgeHistoryState).toBe("PROVEN_EDGE_DEGRADED");
    expect(provenDecayed.triggers.some((t) => t.startsWith("BASELINE_DECAY:"))).toBe(true);
  });
});
