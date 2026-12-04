import { describe, expect, it } from "vitest";
import {
  FROZEN_STRATEGY_ELIGIBILITY_REGISTRY,
  resolveAuthoritativeQualificationStatus,
  selectActionableSignal,
  type StrategyQualificationStatus
} from "./strategy-selection-engine.js";

function makeCandidate(
  strategyId: string,
  overrides?: Partial<Parameters<typeof selectActionableSignal>[0]["candidates"][number]>
) {
  return {
    signal: {
      strategyId,
      strategyVersion: "1.0.0",
      symbol: "BTCUSDT",
      timeframe: "4h" as const,
      direction: "LONG" as const,
      signalTime: 1700000000000,
      entryPrice: 95000,
      stopLoss: 93100,
      takeProfit: 98800,
      riskRewardRatio: 2.0,
      rationale: ["Deterministic eligibility test"]
    },
    qualificationStatus: "QUALIFIED" as StrategyQualificationStatus,
    suitableRegimes: ["TREND_UP"],
    historicalExpectancyR: 0.2,
    historicalOosPf: 1.4,
    clusterCiLowerR: 0.05,
    correlationGroup: "test-group",
    ...overrides
  };
}

describe("Phase 2 Strategy Registry & Eligibility Fail-Closed Integrity", () => {
  it("fails closed for unknown, empty, or unrecognized strategy IDs even when caller passes QUALIFIED", () => {
    expect(resolveAuthoritativeQualificationStatus("UNKNOWN-ARBITRARY-ID", "QUALIFIED")).toBe("INSUFFICIENT_EVIDENCE");
    expect(resolveAuthoritativeQualificationStatus("", "QUALIFIED")).toBe("INSUFFICIENT_EVIDENCE");
    expect(resolveAuthoritativeQualificationStatus("   ", "QUALIFIED")).toBe("INSUFFICIENT_EVIDENCE");
    expect(resolveAuthoritativeQualificationStatus("__proto__", "QUALIFIED")).toBe("INSUFFICIENT_EVIDENCE");
    expect(
      resolveAuthoritativeQualificationStatus("BAD-STATUS-ID", "QUALIFIED", {
        "BAD-STATUS-ID": "BOGUS_STATUS" as StrategyQualificationStatus
      })
    ).toBe("INSUFFICIENT_EVIDENCE");

    const unknownSel = selectActionableSignal({
      symbol: "BTCUSDT",
      timeframe: "4h",
      currentRegime: "TREND_UP",
      dataFreshnessOk: true,
      candidates: [makeCandidate("UNKNOWN-ARBITRARY-ID")]
    });
    expect(unknownSel.decision).toBe("NO_TRADE");
    expect(unknownSel.rejectionReasons).toContain("UNKNOWN-ARBITRARY-ID:STATUS_INSUFFICIENT_EVIDENCE");
  });

  it("blocks retired, insufficient-evidence, research-retained, and shadow-only strategies regardless of caller status", () => {
    expect(Object.values(FROZEN_STRATEGY_ELIGIBILITY_REGISTRY).filter((s) => s === "QUALIFIED")).toHaveLength(0);
    expect(resolveAuthoritativeQualificationStatus("ema-trend-pullback", "QUALIFIED")).toBe("RETIRED");
    expect(resolveAuthoritativeQualificationStatus("SQ-SWING-1D-VOL-EXP-TREND-V1", "QUALIFIED")).toBe("INSUFFICIENT_EVIDENCE");
    expect(resolveAuthoritativeQualificationStatus("pre-event-positioning", "QUALIFIED")).toBe("INSUFFICIENT_EVIDENCE");
    expect(resolveAuthoritativeQualificationStatus("SQ-SWING-4H-DAILY-PULLBACK-V1", "QUALIFIED")).toBe("RESEARCH_RETAINED");
    expect(resolveAuthoritativeQualificationStatus("NX-SWING-1D-DONCHIAN-TREND-V1", "QUALIFIED")).toBe("SHADOW_ONLY");

    const blocked = selectActionableSignal({
      symbol: "BTCUSDT",
      timeframe: "4h",
      currentRegime: "TREND_UP",
      dataFreshnessOk: true,
      candidates: [
        makeCandidate("ema-trend-pullback"),
        makeCandidate("SQ-SWING-1D-VOL-EXP-TREND-V1"),
        makeCandidate("NX-SWING-1D-DONCHIAN-TREND-V1"),
        makeCandidate("SQ-SWING-4H-DAILY-PULLBACK-V1")
      ]
    });
    expect(blocked.decision).toBe("NO_TRADE");
    expect(blocked.rejectionReasons).toEqual([
      "ema-trend-pullback:STATUS_RETIRED",
      "SQ-SWING-1D-VOL-EXP-TREND-V1:STATUS_INSUFFICIENT_EVIDENCE",
      "NX-SWING-1D-DONCHIAN-TREND-V1:STATUS_SHADOW_ONLY",
      "SQ-SWING-4H-DAILY-PULLBACK-V1:STATUS_RESEARCH_RETAINED"
    ]);
  });

  it("blocks incomplete evidence, stale evidence, malformed config hash, and config hash mismatch", () => {
    const registryOverride: Record<string, StrategyQualificationStatus> = {
      "TEST-QUALIFIED-V1": "QUALIFIED"
    };

    const incomplete = selectActionableSignal({
      symbol: "BTCUSDT",
      timeframe: "4h",
      currentRegime: "TREND_UP",
      dataFreshnessOk: true,
      registryOverride,
      candidates: [makeCandidate("TEST-QUALIFIED-V1", { evidenceComplete: false })]
    });
    expect(incomplete.decision).toBe("NO_TRADE");
    expect(incomplete.rejectionReasons).toContain("TEST-QUALIFIED-V1:INCOMPLETE_EVIDENCE_RECORD");

    const stale = selectActionableSignal({
      symbol: "BTCUSDT",
      timeframe: "4h",
      currentRegime: "TREND_UP",
      dataFreshnessOk: true,
      registryOverride,
      candidates: [makeCandidate("TEST-QUALIFIED-V1", { evidenceStale: true })]
    });
    expect(stale.decision).toBe("NO_TRADE");
    expect(stale.rejectionReasons).toContain("TEST-QUALIFIED-V1:STALE_EVIDENCE");

    const malformedHash = selectActionableSignal({
      symbol: "BTCUSDT",
      timeframe: "4h",
      currentRegime: "TREND_UP",
      dataFreshnessOk: true,
      registryOverride,
      candidates: [makeCandidate("TEST-QUALIFIED-V1", { configHash: "bad-hash!" })]
    });
    expect(malformedHash.decision).toBe("NO_TRADE");
    expect(malformedHash.rejectionReasons).toContain("TEST-QUALIFIED-V1:MALFORMED_CONFIG_HASH");

    const mismatchHash = selectActionableSignal({
      symbol: "BTCUSDT",
      timeframe: "4h",
      currentRegime: "TREND_UP",
      dataFreshnessOk: true,
      registryOverride,
      candidates: [
        makeCandidate("TEST-QUALIFIED-V1", {
          configHash: "08d640e0e5f9a97d",
          expectedConfigHash: "6c454019d7daddf2"
        })
      ]
    });
    expect(mismatchHash.decision).toBe("NO_TRADE");
    expect(mismatchHash.rejectionReasons).toContain("TEST-QUALIFIED-V1:CONFIG_HASH_MISMATCH");

    const valid = selectActionableSignal({
      symbol: "BTCUSDT",
      timeframe: "4h",
      currentRegime: "TREND_UP",
      dataFreshnessOk: true,
      registryOverride,
      candidates: [
        makeCandidate("TEST-QUALIFIED-V1", {
          configHash: "08d640e0e5f9a97d",
          expectedConfigHash: "08d640e0e5f9a97d",
          evidenceComplete: true,
          evidenceStale: false
        })
      ]
    });
    expect(valid.decision).toBe("LONG");
  });
});
