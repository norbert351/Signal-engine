# Agent Knowledge Integration Report

**Branch:** `research/complete-trading-knowledge-integration`

---

## 1. Integrated Platform Components & Agent Workflows

The Trading Knowledge Base (`research/source-materials/knowledge-pack.json` and PostgreSQL `trading_knowledge_*` tables) is now integrated into the platform's core intelligence, AI reasoning, worker, and API layers via `TradingKnowledgeService` ([trading-knowledge.ts](file:///home/deploy/Signal-engine/packages/core/src/trading-knowledge.ts)):

| Agent / Service | File | Integration Behavior | Deterministic Safety Preserved |
|---|---|---|---|
| **Signal Fusion / Market-Analysis Agent** | [central-intelligence.ts](file:///home/deploy/Signal-engine/packages/core/src/central-intelligence.ts) | `CentralIntelligenceService.correlateTechnicalSignal()` accepts optional `TradingKnowledgeService`, attaches `knowledgeContext` (strategy citations, conflict cautions, cross-asset warnings), and `generateIntelligenceReport()` adds a `Grounded Trading Knowledge Context` section. | `preservedPrices` (`entry`, `stopLoss`, `targets`, `rewardRisk`) and `quantitativeAuthorityApproved` are immutable; failed quantitative signals are never approved. |
| **Layer 2 AI Reasoning & Explanation Agent** | [ai-engine.ts](file:///home/deploy/Signal-engine/packages/core/src/ai-engine.ts) | `AiProviderRegistry.runLayer2Analysis()` accepts optional `knowledgeService`, retrieves top-3 grounded citations for the active news/event category, and records them in `inputSnapshot.knowledgeContext`. | Layer 3 `DeterministicValidationLayer` continues to enforce all schema, timestamp, URL, and numeric grounding checks. |
| **Intelligence Worker** | [intelligence-worker.ts](file:///home/deploy/Signal-engine/apps/worker/src/intelligence-worker.ts) | `getKnowledgeServiceSafe()` loads the knowledge pack from `loadKnowledgePackFromDb()` and passes it to `runLayer2Analysis()` and `generateIntelligenceReport()`. | Wrapped in `try/catch`; if DB knowledge tables are empty or unreachable, falls back gracefully to `new TradingKnowledgeService(null)` without blocking news/event pipelines. |
| **API Knowledge & Correlation Endpoints** | [intelligence.controller.ts](file:///home/deploy/Signal-engine/apps/api/src/intelligence.controller.ts) | Exposes read-only `GET /knowledge/sources`, `GET /knowledge/rules`, `GET /knowledge/conflicts`, and `GET /knowledge/search?q=...&sourceId=...&topK=...`, plus integrates `knowledgeService` into `POST /intelligence/correlate` and `POST /intelligence/reports`. | Strictly read-only (`GET` + non-executing correlation/report endpoints); `tradingExecution=false` unaffected. |
| **Database Repository** | [knowledge-repository.ts](file:///home/deploy/Signal-engine/packages/database/src/knowledge-repository.ts) | Provides `upsertKnowledgePack()`, `loadKnowledgePackFromDb()`, `listKnowledgeSourcesDb()`, `listKnowledgeRulesDb()`, and `listKnowledgeConflictsDb()` backed by migration `0012_trading_knowledge_base.sql`. | Coexists cleanly with existing `knowledge_*` tables via `trading_knowledge_*` table names. |

---

## 2. Graceful Fallback & Grounding Guarantees

1. **AI / RAG Unavailable Fallback:** When `TradingKnowledgeService` has no loaded pack (`isAvailable() === false`), `retrieveKnowledge()` returns `status: "RAG_UNAVAILABLE"` with `fallbackUsed: true` and `citations: []`. Callers continue operating using the deterministic quantitative engine alone.
2. **Strict `NOT_FOUND_IN_SOURCE` Enforcement:** When a query has no matching domain terms or scores below `minScore` (default `0.16`), `retrieveKnowledge()` returns `status: "NOT_FOUND_IN_SOURCE"` with `citations: []`, never fabricating rules or page numbers.
3. **Citation Verification:** `TradingKnowledgeService.verifyGroundedCitations()` validates that every `[sourceId p.X]` citation tag in an explanation matches the retrieved `KnowledgeCitation[]` list.
4. **Conflict & Cross-Asset Guardrails:** Queries touching contested concepts (e.g., Stoch RSI OB/OS, fixed FX pip stops vs structural SL, London/NY killzones vs 24/7 crypto) automatically surface `KnowledgeConflictRecord[]` and cross-asset cautions.
