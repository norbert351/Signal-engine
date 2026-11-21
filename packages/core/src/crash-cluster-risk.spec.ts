import { describe, expect, it } from "vitest";
import {
  assignCausalShockClusters,
  classifyShockSeverity,
  computeCausalShockFeatures,
  transitionClusterState,
  type CausalShockEventInput
} from "./crash-cluster.js";
import { simulateClusterAwarePortfolio, type ClusterAwareTradeInput } from "./cluster-risk-engine.js";
import type { Candle } from "./index.js";

function makeCandles(count: number, startMs: number, basePrice: number, shockLast = false): Candle[] {
  const out: Candle[] = [];
  let px = basePrice;
  for (let i = 0; i < count; i++) {
    const openTime = startMs + i * 3_600_000;
    const closeTime = openTime + 3_599_999;
    const ret = shockLast && i >= count - 3 ? -0.04 : ((i % 2 === 0 ? 1 : -1) * 0.005);
    const open = px;
    const close = px * (1 + ret);
    const high = Math.max(open, close) * 1.003;
    const low = Math.min(open, close) * 0.997;
    out.push({ openTime, closeTime, open, high, low, close, volume: 1000, complete: true });
    px = close;
  }
  return out;
}

describe("Crash Cluster Intelligence & Cluster-Aware Risk Engine", () => {
  it("computes causal shock features without future candle leakage", () => {
    const start = 1_760_000_000_000;
    const full = makeCandles(80, start, 100, true);
    const evalTs = full[60]!.closeTime;
    const prefix = full.slice(0, 61);

    const featFull = computeCausalShockFeatures({
      symbol: "ETHUSDT",
      timeframe: "1h",
      candles: full,
      evaluationTimestamp: evalTs
    });
    const featPrefix = computeCausalShockFeatures({
      symbol: "ETHUSDT",
      timeframe: "1h",
      candles: prefix,
      evaluationTimestamp: evalTs
    });

    expect(featFull).not.toBeNull();
    expect(featFull).toEqual(featPrefix);
  });

  it("assigns deterministic cluster IDs and does not merge unrelated low-correlation events", () => {
    const t0 = 1_760_000_000_000;
    const events: CausalShockEventInput[] = [
      {
        eventKey: "ev1",
        symbol: "ETHUSDT",
        timeframe: "1h",
        direction: "LONG",
        evaluationTimestamp: t0,
        atrPct: 1.8,
        rangeAtrRatio: 2.5,
        threeBarReturnAtr: -3.4,
        btcCorrelation60: 0.85,
        btcLedShock: true
      },
      {
        eventKey: "ev2",
        symbol: "SOLUSDT",
        timeframe: "1h",
        direction: "LONG",
        evaluationTimestamp: t0 + 3_600_000,
        atrPct: 2.1,
        rangeAtrRatio: 2.6,
        threeBarReturnAtr: -3.2,
        btcCorrelation60: 0.82,
        btcLedShock: true
      },
      {
        eventKey: "ev3",
        symbol: "TRXUSDT",
        timeframe: "1h",
        direction: "LONG",
        evaluationTimestamp: t0 + 3_600_000,
        atrPct: 0.7,
        rangeAtrRatio: 2.3,
        threeBarReturnAtr: -3.1,
        btcCorrelation60: 0.15,
        btcLedShock: false
      }
    ];

    const run1 = assignCausalShockClusters({ events, minCorrelationToMerge: 0.45 });
    const run2 = assignCausalShockClusters({ events, minCorrelationToMerge: 0.45 });
    expect(run1.eventToClusterId.get("ev1")).toBe(run2.eventToClusterId.get("ev1"));
    expect(run1.eventToClusterId.get("ev1")).toBe(run1.eventToClusterId.get("ev2"));
    // TRXUSDT has btcCorrelation60 = 0.15 < 0.45 and btcLedShock = false -> wait: ev1 had btcLedShock=true,
    // so test an isolated cluster without btcLedShock on prior cluster:
    const isolatedEvents = events.map((e) => ({ ...e, btcLedShock: false }));
    const isoRun = assignCausalShockClusters({ events: isolatedEvents, minCorrelationToMerge: 0.45 });
    expect(isoRun.eventToClusterId.get("ev1")).toBe(isoRun.eventToClusterId.get("ev2"));
    expect(isoRun.eventToClusterId.get("ev3")).not.toBe(isoRun.eventToClusterId.get("ev1"));
  });

  it("handles deterministic cluster lifecycle transitions and severity classification", () => {
    expect(classifyShockSeverity(1, 0.7, false)).toBe("LOW");
    expect(classifyShockSeverity(2, 1.0, false)).toBe("MODERATE");
    expect(classifyShockSeverity(3, 1.6, false)).toBe("HIGH");
    expect(classifyShockSeverity(4, 2.5, true)).toBe("EXTREME");

    expect(transitionClusterState({ memberCount: 1, elapsedSinceLastEventMs: 0, expiryMs: 24, cooldownMs: 6 })).toBe("DETECTED");
    expect(transitionClusterState({ memberCount: 2, elapsedSinceLastEventMs: 2, expiryMs: 24, cooldownMs: 6 })).toBe("CONFIRMED");
    expect(transitionClusterState({ memberCount: 3, elapsedSinceLastEventMs: 2, expiryMs: 24, cooldownMs: 6 })).toBe("ACTIVE");
    expect(transitionClusterState({ memberCount: 3, elapsedSinceLastEventMs: 10, expiryMs: 24, cooldownMs: 6 })).toBe("COOLDOWN");
    expect(transitionClusterState({ memberCount: 3, elapsedSinceLastEventMs: 30, expiryMs: 24, cooldownMs: 6 })).toBe("EXPIRED");
    expect(transitionClusterState({ memberCount: 3, elapsedSinceLastEventMs: 1, expiryMs: 24, cooldownMs: 6, invalidated: true })).toBe("INVALIDATED");
  });

  it("enforces cluster caps, risk budgets, sequential spacing, and volatility sizing without double-counting", () => {
    const t0 = 1_760_000_000_000;
    const trades: ClusterAwareTradeInput[] = [
      {
        id: "t1",
        symbol: "ETHUSDT",
        strategyKey: "mb",
        timeframe: "1h",
        direction: "LONG",
        entryTimestamp: t0,
        exitTimestamp: t0 + 10 * 3_600_000,
        grossReturnPct: -1,
        netReturnPct: -1.2,
        realizedR: -1,
        netR: -1.05,
        resolved: true,
        ambiguous: false,
        clusterId: "clu_1",
        clusterSeverity: "HIGH",
        entryAtrPct: 2.0,
        btcCorrelation: 0.85
      },
      {
        id: "t2",
        symbol: "SOLUSDT",
        strategyKey: "mb",
        timeframe: "1h",
        direction: "LONG",
        entryTimestamp: t0 + 3_600_000,
        exitTimestamp: t0 + 11 * 3_600_000,
        grossReturnPct: 1.8,
        netReturnPct: 1.6,
        realizedR: 1.8,
        netR: 1.75,
        resolved: true,
        ambiguous: false,
        clusterId: "clu_1",
        clusterSeverity: "HIGH",
        entryAtrPct: 2.0,
        btcCorrelation: 0.85
      },
      {
        id: "t3",
        symbol: "AVAXUSDT",
        strategyKey: "mb",
        timeframe: "1h",
        direction: "LONG",
        entryTimestamp: t0 + 3_600_000,
        exitTimestamp: t0 + 12 * 3_600_000,
        grossReturnPct: -1,
        netReturnPct: -1.2,
        realizedR: -1,
        netR: -1.05,
        resolved: true,
        ambiguous: false,
        clusterId: "clu_1",
        clusterSeverity: "HIGH",
        entryAtrPct: 2.0,
        btcCorrelation: 0.85
      }
    ];

    const res = simulateClusterAwarePortfolio(trades, {
      initialCapital: 10000,
      baseRiskPerTradePct: 1.0,
      maxConcurrentPositions: 5,
      onePerSymbol: true,
      maxPerCluster: 2,
      clusterRiskBudgetR: 1.0,
      volatilitySizing: { enabled: true, baselineAtrPct: 1.0, minScale: 0.25, maxScale: 1.0 },
      correlationExposure: { enabled: true, minCorrThreshold: 0.6 }
    });

    expect(res.actualUserAccountExposureKnown).toBe(false);
    expect(res.acceptedPositions).toBe(2);
    expect(res.rejectedSignals).toBe(1);
    expect(res.rejectionBreakdown.max_per_cluster).toBe(1);
    expect(res.sizedPortfolio.maxClusterConcurrencyObserved).toBe(2);
    expect(res.sizedPortfolio.maxClusterRiskRObserved).toBeLessThanOrEqual(1.0);
    expect(res.acceptedTrades[0]!.allocatedRiskPct).toBe(0.5);
  });
});
