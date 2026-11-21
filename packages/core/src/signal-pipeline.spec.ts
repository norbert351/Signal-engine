import { describe, expect, it } from "vitest";
import type { Candle } from "./index.js";
import { advanceSetupLifecycle, detectSetups } from "./setup-detector.js";
import { assessSignalRisk } from "./risk.js";
import { rankSignals } from "./signal-ranking.js";
import { evaluateAiExplanationQuality, explainSignalWithDeepSeek } from "./deepseek-research.js";
import { trackShadowSignalOutcome } from "./shadow-tracker.js";
import { buildMarketIntelligenceSnapshot, evaluateSignalWithIntelligence } from "./market-intelligence-snapshot.js";
import { TradingKnowledgeService } from "./trading-knowledge.js";

function trendBars(count: number, stepMs: number, startPrice: number, drift: number, startMs = Date.UTC(2026, 0, 1)): Candle[] {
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

describe("Complete Signal Pipeline (Setups, Risk, Ranking, Explanation, Shadow)", () => {
  it("detects setups and advances lifecycle through expiry and invalidation", () => {
    const startMs = Date.UTC(2026, 0, 1);
    const entry = trendBars(80, 3_600_000, 100, 0.5, startMs);
    const trend = trendBars(80, 14_400_000, 100, 1.5, startMs - 80 * 14_400_000);
    // Pullback bar followed by EMA reclaim bar
    entry[78] = {
      ...entry[78]!,
      low: entry[78]!.close - 5,
      close: entry[78]!.close - 0.5
    };
    entry[79] = {
      ...entry[79]!,
      open: entry[78]!.close,
      close: entry[78]!.close + 2,
      high: entry[78]!.close + 2.5,
      low: entry[78]!.close - 0.2
    };

    const setups = detectSetups({ symbol: "BTCUSDT", timeframe: "1h", entryCandles: entry, trendCandles: trend });
    expect(setups.length).toBeGreaterThan(0);
    const stp = setups[0]!;
    expect(stp.state).toBe("CONFIRMED");

    const evalStp = advanceSetupLifecycle(stp, { ...entry[79]!, closeTime: stp.detectedAt + 1000 }, "EVALUATE");
    expect(evalStp.state).toBe("EVALUATED");

    const expStp = advanceSetupLifecycle(stp, { ...entry[79]!, closeTime: stp.expiresAt + 1000 }, "TICK");
    expect(expStp.state).toBe("EXPIRED");
  });

  it("validates costed signal risk and ranks only eligible signals", () => {
    const good = assessSignalRisk({
      direction: "LONG",
      entry: 100,
      stopLoss: 98,
      targets: [105, 108],
      policy: { minimumRewardRisk: 2, maximumStopDistancePct: 5, maxTargets: 2 },
      dataQualityState: "HEALTHY"
    });
    expect(good.valid).toBe(true);
    expect(good.costedRewardRisk[0]!).toBeLessThan(good.grossRewardRisk[0]!);

    const stale = assessSignalRisk({
      direction: "LONG",
      entry: 100,
      stopLoss: 98,
      targets: [105],
      policy: { minimumRewardRisk: 2, maximumStopDistancePct: 5, maxTargets: 2 },
      dataQualityState: "STALE"
    });
    expect(stale.valid).toBe(false);

    const ranked = rankSignals([
      {
        id: "s1",
        symbol: "BTCUSDT",
        timeframe: "1h",
        strategyKey: "ema-trend-pullback",
        eligible: true,
        riskValid: true,
        strategyApproved: false,
        qualityScore: 78,
        costedRewardRisk: 2.3,
        dataQualityState: "HEALTHY"
      },
      {
        id: "s2",
        symbol: "ETHUSDT",
        timeframe: "1h",
        strategyKey: "ema-trend-pullback",
        eligible: true,
        riskValid: false,
        strategyApproved: true,
        qualityScore: 99,
        costedRewardRisk: 3.0,
        dataQualityState: "HEALTHY"
      }
    ]);
    expect(ranked[0]!.id).toBe("s1");
    expect(ranked[0]!.rank).toBe(1);
    expect(ranked[1]!.rejectedFromRanking).toBe(true);
    expect(ranked[1]!.rank).toBeNull();
  });

  it("explains signals deterministically without altering levels and evaluates quality", async () => {
    const prev = process.env.DEEPSEEK_API_KEY;
    delete process.env.DEEPSEEK_API_KEY;
    try {
      const res = await explainSignalWithDeepSeek({
        signalId: "sig-1",
        symbol: "BTCUSDT",
        timeframe: "1h",
        direction: "LONG",
        strategyKey: "ema-trend-pullback",
        entry: 90000,
        stopLoss: 89000,
        targets: [92000],
        rewardRisk: 2.0,
        context: {
          inputSnapshotId: "snap-1",
          symbol: "BTCUSDT",
          snapshotTimestampIso: "2026-11-20T08:00:00.000Z",
          dataQualityState: "HEALTHY",
          candleTimestamps: {},
          primaryRegime: "TRENDING_BULLISH",
          directionalBias: "BULLISH",
          structuralAlignment: "STRONG_ALIGNMENT",
          relevantLevels: { supports: [89000], resistances: [92000] },
          crossMarketObservations: [],
          verifiedEvents: [],
          knowledgeCitations: ["EmperorBTC Manual"],
          contradictoryEvidence: []
        }
      });
      expect(res.preservedLevels).toEqual({ entry: 90000, stopLoss: 89000, targets: [92000] });
      const evalRes = evaluateAiExplanationQuality(res.explanation.output, "snap-1:sig-1", [90000, 89000, 92000, 2026, 11, 20]);
      expect(evalRes.passed).toBe(true);
    } finally {
      if (prev !== undefined) process.env.DEEPSEEK_API_KEY = prev;
    }
  });

  it("tracks shadow signal outcomes accurately and keeps unresolved signals pending", () => {
    const t0 = Date.UTC(2026, 0, 1, 0, 0, 0);
    const pending = trackShadowSignalOutcome({
      direction: "LONG",
      entry: 100,
      stopLoss: 98,
      targets: [104, 106],
      evaluatedAt: t0,
      expiresAt: t0 + 10 * 3_600_000,
      subsequentCandles: [
        { openTime: t0 + 1, closeTime: t0 + 3_600_000, open: 100, high: 101, low: 99, close: 100.5, volume: 10, complete: true }
      ]
    });
    expect(pending.resolved).toBe(false);
    expect(pending.status).toBe("PENDING");
    expect(pending.netReturnPct).toBeNull();

    const hitTp1 = trackShadowSignalOutcome({
      direction: "LONG",
      entry: 100,
      stopLoss: 98,
      targets: [104, 106],
      evaluatedAt: t0,
      expiresAt: t0 + 10 * 3_600_000,
      subsequentCandles: [
        { openTime: t0 + 1, closeTime: t0 + 3_600_000, open: 100, high: 104.5, low: 99, close: 104, volume: 10, complete: true }
      ]
    });
    expect(hitTp1.resolved).toBe(true);
    expect(hitTp1.status).toBe("TARGET_1_HIT");
    expect(hitTp1.netReturnPct!).toBeCloseTo(3.9, 2);

    const hitTp2 = trackShadowSignalOutcome({
      direction: "LONG",
      entry: 100,
      stopLoss: 98,
      targets: [104, 106],
      evaluatedAt: t0,
      expiresAt: t0 + 10 * 3_600_000,
      subsequentCandles: [
        { openTime: t0 + 1, closeTime: t0 + 3_600_000, open: 100, high: 104.5, low: 99, close: 104, volume: 10, complete: true },
        { openTime: t0 + 3_600_001, closeTime: t0 + 7_200_000, open: 104, high: 106.5, low: 103.5, close: 106, volume: 10, complete: true }
      ]
    });
    expect(hitTp2.resolved).toBe(true);
    expect(hitTp2.status).toBe("TARGET_2_HIT");
    expect(hitTp2.netReturnPct!).toBeCloseTo(5.9, 2);

    const invalidated = trackShadowSignalOutcome({
      direction: "SHORT",
      entry: 100,
      stopLoss: 103,
      targets: [96, 94],
      invalidationPrice: 101.5,
      evaluatedAt: t0,
      expiresAt: t0 + 10 * 3_600_000,
      subsequentCandles: [
        { openTime: t0 + 1, closeTime: t0 + 3_600_000, open: 100, high: 102, low: 99.5, close: 101.8, volume: 10, complete: true }
      ]
    });
    expect(invalidated.resolved).toBe(true);
    expect(invalidated.status).toBe("INVALIDATED");
  });

  it("enriches MarketIntelligenceSnapshot with regimeV2, crossMarket, and structure/liquidity advisories without altering levels", () => {
    const startMs = Date.UTC(2026, 0, 1);
    const eth1h = trendBars(80, 3_600_000, 200, -0.4, startMs).map((b, i) => {
      const wave = Math.sin(i * 0.5) * 2.5;
      return { ...b, open: b.open + wave, high: b.high + wave, low: b.low + wave, close: b.close + wave };
    });
    const eth4h = trendBars(80, 14_400_000, 200, -1.2, startMs - 80 * 14_400_000);
    const btc1h = trendBars(80, 3_600_000, 50000, -100, startMs);
    const snap = buildMarketIntelligenceSnapshot({
      symbol: "ETHUSDT",
      market: "crypto_perpetual",
      provider: "binance_usdm",
      snapshotTimestamp: eth1h.at(-1)!.closeTime,
      primaryTimeframe: "1h",
      btcCandles: btc1h,
      candlesByTimeframe: { "1h": eth1h, "4h": eth4h }
    });
    expect(snap.regimeV2).toBeDefined();
    expect(snap.crossMarket).toHaveLength(1);
    expect(snap.crossMarket[0]!.symbolB).toBe("BTCUSDT");

    const evalRes = evaluateSignalWithIntelligence({
      snapshot: snap,
      strategyKey: "ema-trend-pullback",
      strategyVersion: 1,
      direction: "LONG",
      entry: 170,
      stopLoss: 165,
      targets: [180],
      quantitativeValid: true,
      strategyEnabled: true,
      strategyApproved: true,
      instrumentAvailable: true
    });
    expect(evalRes.preservedLevels.entry).toBe(170);
    expect(evalRes.preservedLevels.stopLoss).toBe(165);
    expect(evalRes.advisoryWarnings.some((w) => w.includes("Primary structure trend"))).toBe(true);

    const kSvc = new TradingKnowledgeService(null);
    const kCtx = kSvc.assessTechnicalSignal({
      symbol: "ETHUSDT",
      market: "crypto_perpetual",
      timeframe: "1h",
      strategyKey: "ema-trend-pullback",
      strategyVersion: 1,
      direction: "LONG",
      entry: 170,
      stopLoss: 165,
      targets: [180],
      rewardRisk: 2.0,
      qualityScore: 75,
      quantitativeValid: true,
      publishedAtMs: eth1h.at(-1)!.closeTime
    });
    expect(kCtx.status).toBe("RAG_UNAVAILABLE");
    expect(kCtx.preservedPrices.entry).toBe(170);
  });
});
