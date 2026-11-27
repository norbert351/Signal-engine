import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  AiProviderRegistry,
  CentralIntelligenceService,
  TradingKnowledgeService,
  type KnowledgePack,
  type TechnicalSignalSnapshot
} from "./index.js";

function loadPack(): KnowledgePack {
  const packPath = resolve(__dirname, "../../../research/source-materials/knowledge-pack.json");
  return JSON.parse(readFileSync(packPath, "utf8")) as KnowledgePack;
}

describe("TradingKnowledgeService & Multi-Agent Grounding", () => {
  const pack = loadPack();
  const service = new TradingKnowledgeService(pack);

  it("loads complete verified source inventory (7 sources, 614 chunks, 627 visual assets)", () => {
    const stats = service.getStats();
    expect(stats.available).toBe(true);
    expect(stats.sourceCount).toBe(7);
    expect(stats.chunkCount).toBe(614);
    expect(stats.ruleCount).toBe(7);
    expect(stats.visualAssetCount).toBe(627);
    expect(stats.conflictCount).toBe(4);
  });

  it("retrieves grounded citations & conflict warnings for EmperorBTC Strategy 1", () => {
    const res = service.retrieveKnowledge({
      query: "Pivot Points VWAP Stoch RSI crossover overbought",
      topK: 5
    });
    expect(res.status).toBe("GROUNDED");
    expect(res.citations.length).toBeGreaterThan(0);
    expect(res.citations.some((c) => c.sourceId === "emperorbtc-manual" || c.sourceId === "emperorbtc-strategy-image")).toBe(
      true
    );
    expect(res.conflicts.some((cf) => cf.conflictKey === "CONFLICT-STOCH-RSI-OB-OS")).toBe(true);
  });

  it("retrieves grounded citations for Wade FX, Candlestick Bible, Stop Loss, Rayner, and SMC", () => {
    const wade = service.retrieveKnowledge({ query: "Stop Hunt BMS RTO Order Block OTE 61.8", topK: 4 });
    expect(wade.status).toBe("GROUNDED");
    expect(wade.citations.some((c) => c.sourceId === "wade-fx-setups")).toBe(true);

    const ctb = service.retrieveKnowledge({ query: "Pin Bar Hammer Engulfing support resistance confluence", topK: 4 });
    expect(ctb.status).toBe("GROUNDED");
    expect(ctb.citations.some((c) => c.sourceId === "candlestick-trading-bible")).toBe(true);

    const sl = service.retrieveKnowledge({ query: "stop loss technical invalidation position size", topK: 4 });
    expect(sl.status).toBe("GROUNDED");
    expect(sl.citations.some((c) => c.sourceId === "emperorbtc-stop-loss")).toBe(true);

    const rayner = service.retrieveKnowledge({ query: "Stage 1 Accumulation Daily Support 1H reversal", topK: 4 });
    expect(rayner.status).toBe("GROUNDED");
    expect(rayner.citations.some((c) => c.sourceId === "rayner-reversal")).toBe(true);

    const smc = service.retrieveKnowledge({ query: "Supply Demand RBD DBR RBR DBD imbalance ChoCH", topK: 4 });
    expect(smc.status).toBe("GROUNDED");
    expect(smc.citations.some((c) => c.sourceId === "smart-money-concepts")).toBe(true);
  });

  it("enforces NOT_FOUND_IN_SOURCE for out-of-domain queries", () => {
    const res = service.retrieveKnowledge({
      query: "quantum entanglement astrological lunar cycle photosynthesis",
      minScore: 0.2
    });
    expect(res.status).toBe("NOT_FOUND_IN_SOURCE");
    expect(res.citations).toHaveLength(0);
    expect(res.answer).toContain("NOT_FOUND_IN_SOURCE");
  });

  it("verifies grounded citations and rejects hallucinated page references", () => {
    const res = service.retrieveKnowledge({ query: "VWAP Pivot Stoch RSI", topK: 3 });
    const firstTag = res.citations[0]!.citationTag;
    const ok = TradingKnowledgeService.verifyGroundedCitations(`Based on ${firstTag}, Stoch RSI uses K/D cross.`, res.citations);
    expect(ok.valid).toBe(true);
    expect(ok.ungroundedTags).toHaveLength(0);

    const bad = TradingKnowledgeService.verifyGroundedCitations(
      `Based on [emperorbtc-manual p.999], use 100x leverage.`,
      res.citations
    );
    expect(bad.valid).toBe(false);
    expect(bad.ungroundedTags).toContain("[emperorbtc-manual p.999]");
  });

  it("degrades gracefully when RAG is unavailable and never overrides deterministic risk/prices", async () => {
    const unavailable = new TradingKnowledgeService(null);
    const ragRes = unavailable.retrieveKnowledge({ query: "VWAP" });
    expect(ragRes.status).toBe("RAG_UNAVAILABLE");
    expect(ragRes.fallbackUsed).toBe(true);

    const invalidSignal: TechnicalSignalSnapshot = {
      symbol: "BTCUSDT",
      market: "crypto_perpetual",
      timeframe: "15m",
      strategyKey: "market-structure-continuation",
      strategyVersion: 1,
      direction: "LONG",
      entry: 65000,
      stopLoss: 64000,
      targets: [67000],
      rewardRisk: 2.0,
      qualityScore: 80,
      quantitativeValid: false,
      publishedAtMs: Date.now()
    };

    const fusedRejected = CentralIntelligenceService.correlateTechnicalSignal(
      invalidSignal,
      [],
      [],
      invalidSignal.publishedAtMs,
      service
    );
    expect(fusedRejected.quantitativeAuthorityApproved).toBe(false);
    expect(fusedRejected.preservedPrices).toEqual({
      entry: 65000,
      stopLoss: 64000,
      targets: [67000],
      rewardRisk: 2.0
    });

    const validSignal: TechnicalSignalSnapshot = { ...invalidSignal, quantitativeValid: true };
    const fusedValid = CentralIntelligenceService.correlateTechnicalSignal(
      validSignal,
      [],
      [],
      validSignal.publishedAtMs,
      service
    );
    expect(fusedValid.quantitativeAuthorityApproved).toBe(true);
    expect(fusedValid.knowledgeContext?.status).toBe("GROUNDED");
    expect(fusedValid.preservedPrices.entry).toBe(65000);
    expect(fusedValid.preservedPrices.stopLoss).toBe(64000);

    const aiRes = await AiProviderRegistry.runLayer2Analysis(
      [
        {
          sourceKey: "official_central_bank_calendar",
          url: "https://www.federalreserve.gov",
          title: "Fed holds rates steady amid inflation monitoring",
          summary: "FOMC maintained target range.",
          publishedAt: new Date(),
          collectedAt: new Date(),
          contentHash: "hash1",
          titleFingerprint: "fp1",
          category: "macro",
          importance: "high",
          directionBias: "neutral",
          credibilityScore: 95,
          relevanceScore: 85,
          entities: [],
          facts: [],
          affectedInstruments: [{ symbol: "BTCUSDT", market: "crypto_perpetual", relationshipType: "macro", directionHypothesis: "neutral", relevanceScore: 80 }]
        }
      ],
      undefined,
      { knowledgeService: service }
    );
    expect(aiRes.runRecord.validation.valid).toBe(true);
    expect(aiRes.runRecord.inputSnapshot).toHaveProperty("knowledgeContext");
  });

  it("tokenizes hyphenated strategyKey in assessTechnicalSignal", () => {
    const service = new TradingKnowledgeService(loadPack());
    const ctx = service.assessTechnicalSignal({
      symbol: "BTCUSDT",
      timeframe: "1h",
      strategyKey: "market-structure-continuation",
      direction: "LONG",
      entry: 100,
      stopLoss: 95,
      targets: [110]
    });
    expect(ctx.status).not.toBe("NOT_FOUND_IN_SOURCE");
    expect(ctx.citations.length).toBeGreaterThan(0);
  });
});
