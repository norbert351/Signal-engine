# Multi-Agent Trading Knowledge Evaluation Report

**Date:** 2026-11-19  
**Service:** `AgentEvaluationService` ([agent-evaluation.ts](file:///home/deploy/Signal-engine/packages/core/src/agent-evaluation.ts))  
**Dataset:** `agent-eval-v1` (14 reproducible cases across all 6 trading manuals, strategy infographic, 5 documented conflicts, visual metadata, negative `NOT_FOUND_IN_SOURCE` probes, and deterministic safety invariants)  
**Knowledge Pack:** `research/source-materials/knowledge-pack.json` (614 chunks, 627 visual assets, 4 conflict records)

---

## 1. Benchmark Scorecard (`agent-eval-v1`, `topK = 5`)

| Metric | Result | Notes |
|---|---:|---|
| **Cases Passed** | **14 / 14 (100%)** | All positive, conflict, visual-metadata, negative, and safety checks passed |
| **Precision@5 (Hybrid)** | **0.8000** | Up from `0.6833` lexical-only baseline |
| **Recall@5** | **0.9167** | Expected source IDs retrieved in top-5 |
| **Mean Reciprocal Rank (MRR, Hybrid)** | **0.9028** | Up from `0.6944` lexical-only baseline |
| **Source Coverage** | **1.0000** | 12/12 positive cases retrieved expected source(s) |
| **Page Reference Accuracy** | **1.0000** | Every retrieved citation carries `pdfPageIndex1` or `printedPage` |
| **Visual Reference Accuracy** | **1.0000** | Metadata & page provenance verified (`visualImageUnderstandingSupported: false`) |
| **Conflict Detection Accuracy** | **1.0000** | All 3 conflict scenarios surfaced matching `KnowledgeConflictRecord` |
| **`NOT_FOUND_IN_SOURCE` Accuracy** | **1.0000** | 2/2 out-of-domain queries (`EVAL-NEG-01`, `EVAL-NEG-02`) rejected without fabrication |
| **Unsupported Claim Rate** | **0.0000** | Verified via `TradingKnowledgeService.verifyGroundedCitations()` |
| **RAG Unavailable Fallback** | **PASS** | `TradingKnowledgeService(null)` returns `RAG_UNAVAILABLE` with `fallbackUsed: true` |
| **Risk Authority Preserved** | **PASS** | `CentralIntelligenceService.correlateTechnicalSignal()` preserves immutable prices & `quantitativeAuthorityApproved: false` |

---

## 2. Defect Discovered & Fixed During Evaluation

During initial evaluation, `EVAL-NEG-01` (*"black scholes options gamma scalping implied volatility surface"*) and `EVAL-NEG-02` (*"elliott wave 5-3 impulse diagonal corrective abc count"*) initially returned `GROUNDED` (`notFoundAccuracy = 0.0`) because `TradingKnowledgeService.retrieveKnowledge()` only required `lexicalScore > 0`, allowing a single generic word collision (e.g., `"volatility"` or `"impulse"`) combined with 128-dim hash embedding cosine similarity to exceed `minScore = 0.16`.

**Fix Applied ([trading-knowledge.ts](file:///home/deploy/Signal-engine/packages/core/src/trading-knowledge.ts#L353)):**  
Required `lexicalScore >= (queryTokens.length >= 3 ? 0.2 : 0.01)` so multi-term out-of-domain queries with only 1 accidental token overlap cannot be falsely grounded. Re-running `AgentEvaluationService.evaluate()` confirmed `notFoundAccuracy` improved from `0.0` to `1.0` (`14/14` passed).

---

## 3. Honest Limitations

1. **Deterministic 128-dim Hash Embeddings:** The hybrid scorer uses deterministic token-hash embeddings, not a learned transformer embedding model; semantic paraphrase recall outside shared domain vocabulary remains limited.
2. **Visual Asset Understanding:** Agents trace visual asset IDs, captions, and PDF page numbers accurately (`visualReferenceAccuracy = 1.0`), but direct pixel/chart image vision is **unsupported** (`visualImageUnderstandingSupported: false`).
