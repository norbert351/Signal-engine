import { afterEach, describe, expect, it } from "vitest";
import { AiProviderRegistry } from "./ai-engine.js";
import {
  resetDeepSeekCircuitBreaker,
  runMarketResearchAiAnalysis,
  validateMarketResearchAiOutput,
  type MarketResearchAiContext
} from "./deepseek-research.js";

const sampleCtx: MarketResearchAiContext = {
  inputSnapshotId: "snap-btc-1h-001",
  symbol: "BTCUSDT",
  snapshotTimestampIso: "2026-11-20T08:00:00.000Z",
  dataQualityState: "HEALTHY",
  candleTimestamps: { "1d": "2026-11-19T23:59:59.999Z", "4h": "2026-11-20T07:59:59.999Z" },
  primaryRegime: "TRENDING_BULLISH",
  directionalBias: "BULLISH",
  structuralAlignment: "STRONG_ALIGNMENT",
  relevantLevels: { supports: [90000], resistances: [95000] },
  crossMarketObservations: ["BTC-ETH 1h Pearson r=0.89 (n=60)"],
  verifiedEvents: [],
  knowledgeCitations: ["Wade FX p.46"],
  contradictoryEvidence: []
};

describe("DeepSeek Market Research AI", () => {
  afterEach(() => {
    resetDeepSeekCircuitBreaker();
  });

  it("includes deepseek in AiProviderRegistry", () => {
    const providers = AiProviderRegistry.listProviders();
    expect(providers.some((p) => p.key === "deepseek" && p.credentialEnvVar === "DEEPSEEK_API_KEY")).toBe(true);
  });

  it("falls back deterministically when DEEPSEEK_API_KEY is absent", async () => {
    const prev = process.env.DEEPSEEK_API_KEY;
    delete process.env.DEEPSEEK_API_KEY;
    try {
      const res = await runMarketResearchAiAnalysis(sampleCtx);
      expect(res.usedFallback).toBe(true);
      expect(res.providerKey).toBe("deterministic_fallback");
      expect(res.output.input_snapshot_id).toBe(sampleCtx.inputSnapshotId);
      expect(validateMarketResearchAiOutput(res.output, sampleCtx.inputSnapshotId).valid).toBe(true);
    } finally {
      if (prev !== undefined) process.env.DEEPSEEK_API_KEY = prev;
    }
  });

  it("validates structured DeepSeek response and trips circuit breaker after 3 failures", async () => {
    const prev = process.env.DEEPSEEK_API_KEY;
    process.env.DEEPSEEK_API_KEY = "test-key-not-real";
    try {
      const okFetch = async () =>
        new Response(
          JSON.stringify({
            model: "deepseek-chat",
            usage: { prompt_tokens: 120, completion_tokens: 80 },
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    market_summary: "BTCUSDT is trending bullish across 1d and 4h.",
                    directional_context: "BULLISH",
                    timeframe_alignment: "STRONG_ALIGNMENT",
                    market_structure_interpretation: "Higher highs and higher lows intact.",
                    relevant_levels: ["Support: 90000"],
                    cross_market_observations: ["BTC-ETH r=0.89"],
                    relevant_events: [],
                    supporting_evidence: ["EMA20 > EMA50"],
                    conflicting_evidence: [],
                    risks: ["Volatility spike risk"],
                    uncertainties: ["Uncalibrated regime score"],
                    invalidation_conditions: ["Close below 90000"],
                    source_references: ["Wade FX p.46"]
                  })
                }
              }
            ]
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );

      const okRes = await runMarketResearchAiAnalysis(sampleCtx, { customFetch: okFetch as unknown as typeof fetch });
      expect(okRes.usedFallback).toBe(false);
      expect(okRes.providerKey).toBe("deepseek");
      expect(okRes.estimatedCostUsd).toBeGreaterThan(0);

      const failFetch = async () => new Response("error", { status: 503 });
      for (let i = 0; i < 3; i++) {
        const r = await runMarketResearchAiAnalysis(sampleCtx, { customFetch: failFetch as unknown as typeof fetch });
        expect(r.usedFallback).toBe(true);
      }
      // 4th call should hit open circuit breaker immediately without calling fetch
      let called = false;
      const shouldNotCall = async () => {
        called = true;
        return new Response("{}", { status: 200 });
      };
      const cbRes = await runMarketResearchAiAnalysis(sampleCtx, { customFetch: shouldNotCall as unknown as typeof fetch });
      expect(called).toBe(false);
      expect(cbRes.errorMessage).toContain("circuit breaker");
    } finally {
      if (prev === undefined) delete process.env.DEEPSEEK_API_KEY;
      else process.env.DEEPSEEK_API_KEY = prev;
    }
  });

  it("distinguishes all 5 AI provider states and redacts secrets from error messages", async () => {
    const prev = process.env.DEEPSEEK_API_KEY;
    try {
      delete process.env.DEEPSEEK_API_KEY;
      const missing = AiProviderRegistry.listProviders();
      expect(missing.find((p) => p.key === "deepseek")?.healthStatus).toBe("awaiting_credentials");
      expect(missing.find((p) => p.key === "deterministic_fallback")?.healthStatus).toBe("verified");

      process.env.DEEPSEEK_API_KEY = "sk-secret-value-1234567890";
      const unverified = AiProviderRegistry.listProviders();
      expect(unverified.find((p) => p.key === "deepseek")?.healthStatus).toBe("configured_unverified");

      const verified = AiProviderRegistry.listProviders({ verifiedProviders: ["deepseek"] });
      expect(verified.find((p) => p.key === "deepseek")?.healthStatus).toBe("verified");

      const unavailable = AiProviderRegistry.listProviders({ unavailableProviders: ["deepseek"] });
      expect(unavailable.find((p) => p.key === "deepseek")?.healthStatus).toBe("unavailable");

      const disabled = AiProviderRegistry.listProviders({ disabledProviders: ["deepseek"] });
      expect(disabled.find((p) => p.key === "deepseek")?.healthStatus).toBe("disabled");

      const leakyFetch = async () => {
        throw new Error("Failed with Bearer sk-verysecretkey12345 and ?apikey=mysecretkey123");
      };
      const errRes = await runMarketResearchAiAnalysis(sampleCtx, { customFetch: leakyFetch as unknown as typeof fetch });
      expect(errRes.usedFallback).toBe(true);
      expect(errRes.errorMessage).not.toContain("sk-verysecretkey12345");
      expect(errRes.errorMessage).not.toContain("mysecretkey123");
    } finally {
      if (prev === undefined) delete process.env.DEEPSEEK_API_KEY;
      else process.env.DEEPSEEK_API_KEY = prev;
    }
  });
});
