# Agent Knowledge Evaluation Report

**Date:** 2026-11-19  
**Service:** `AgentEvaluationService` ([agent-evaluation.ts](file:///home/deploy/Signal-engine/packages/core/src/agent-evaluation.ts))  
**Dataset:** `agent-eval-v1` (14 reproducible cases persisted in `agent_evaluation_runs`)  
**Knowledge Pack:** `research/source-materials/knowledge-pack.json` (614 chunks, 627 visual assets, conflict registry)

---

## 1. Evaluation Scorecard (`agent-eval-v1`, `topK = 5`)

| Metric | Value | Notes |
|---|---:|---|
| **Cases Passed** | **14 / 14 (100%)** | `failed_cases = 0` |
| **Precision@5 (Hybrid)** | **0.8000** | vs `0.6000` lexical-only baseline |
| **Recall@5** | **0.9167** | Expected source IDs retrieved in top-5 |
| **Mean Reciprocal Rank (Hybrid)** | **0.9028** | vs `0.6389` lexical-only baseline |
| **Source Coverage** | **1.0000** | All positive cases retrieved expected source(s) |
| **Page Reference Accuracy** | **1.0000** | Verified `pdfPageIndex1` / `printedPage` provenance |
| **Visual Reference Accuracy** | **1.0000** | Metadata & page provenance verified |
| **Visual Image Understanding** | **false** | `visualImageUnderstandingSupported: false` (explicitly marked unsupported) |
| **Conflict Detection Accuracy** | **1.0000** | Preserves source disagreements without silent merging |
| **`NOT_FOUND_IN_SOURCE` Accuracy** | **1.0000** | Out-of-domain queries rejected without fabrication |
| **Unsupported Claim Rate** | **0.0000** | Verified via `verifyGroundedCitations()` |
| **RAG Unavailable Fallback** | **PASS** | Returns `RAG_UNAVAILABLE` with `fallbackUsed: true` |
| **Risk Authority Preserved** | **PASS** | Deterministic quantitative/risk decisions remain immutable |

---

## 2. Key Defect Fixed & Limitations

- **False-Positive Grounding Fix ([trading-knowledge.ts](file:///home/deploy/Signal-engine/packages/core/src/trading-knowledge.ts#L353)):** Enforced `lexicalScore >= (queryTokens.length >= 3 ? 0.2 : 0.01)` so single-word overlaps with 128-dim hash embeddings cannot falsely ground out-of-domain queries (`notFoundAccuracy` improved from `0.0` to `1.0`).
- **Limitations:** Deterministic 128-dim hash embeddings have limited semantic paraphrase recall outside shared domain vocabulary, and direct chart pixel vision is unsupported (`visualImageUnderstandingSupported: false`).
