import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { AgentEvaluationService } from "./agent-evaluation.js";
import { TradingKnowledgeService, type KnowledgePack } from "./trading-knowledge.js";

function loadPack(): KnowledgePack {
  const path = resolve(process.cwd(), "../../research/source-materials/knowledge-pack.json");
  return JSON.parse(readFileSync(path, "utf8")) as KnowledgePack;
}

describe("AgentEvaluationService", () => {
  it("evaluates retrieval, citations, conflicts, NOT_FOUND_IN_SOURCE, visual metadata, and safety invariants", () => {
    const pack = loadPack();
    const svc = new TradingKnowledgeService(pack);
    const summary = AgentEvaluationService.evaluate(svc, pack, 5);

    expect(summary.datasetVersion).toBe("agent-eval-v1");
    expect(summary.totalCases).toBe(14);
    expect(summary.metrics.ragFallbackPassed).toBe(true);
    expect(summary.metrics.riskAuthorityPreserved).toBe(true);
    expect(summary.metrics.visualImageUnderstandingSupported).toBe(false);
    expect(summary.metrics.notFoundAccuracy).toBe(1);
    expect(summary.metrics.unsupportedClaimRate).toBe(0);
    expect(summary.metrics.sourceCoverage).toBeGreaterThanOrEqual(0.8);
    expect(summary.metrics.meanReciprocalRank).toBeGreaterThan(0.5);
  });
});
