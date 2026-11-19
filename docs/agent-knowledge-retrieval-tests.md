# Agent Knowledge Retrieval Tests

**Test Suites Executed & Observed:**

1. **TypeScript Core & Agent Integration Tests (`@signal-engine/core`)**
   - File: [trading-knowledge.spec.ts](file:///home/deploy/Signal-engine/packages/core/src/trading-knowledge.spec.ts)
   - Result: **6 test files passed, 52/52 tests passed** (6 new trading knowledge & agent tests + 46 existing core/indicator/strategy/intelligence/scenario tests).
   - Verified behaviors:
     - Loads `knowledge-pack.json` with 7 sources, 614 page-level chunks, 7 structured rules, 627 visual assets, and 4 conflicts.
     - Multi-source retrieval across all 6 PDFs + EmperorBTC strategy image.
     - `CentralIntelligenceService.correlateTechnicalSignal()` attaches `knowledgeContext` while keeping `preservedPrices` immutable and never overriding `quantitativeValid = false`.
     - `AiProviderRegistry.runLayer2Analysis()` enriches `inputSnapshot.knowledgeContext` and passes `DeterministicValidationLayer`.
     - Graceful `RAG_UNAVAILABLE` fallback when `TradingKnowledgeService(null)` is used.

2. **TypeScript Monorepo Suites (`@signal-engine/market-data`, `@signal-engine/api`, `@signal-engine/worker`)**
   - `@signal-engine/market-data`: **42 passed**, 4 skipped (`twelve-data.live.spec.ts` live external key suite).
   - `@signal-engine/api`: **19 passed** (3 test files).
   - `@signal-engine/worker`: **35 passed** (3 test files).

3. **Python Research Engine (`services/research`)**
   - Existing suite (`pytest -q`): **39 passed**.
   - Knowledge retrieval suite (`pytest tests/test_knowledge.py -v`): **3 passed** (`GROUNDED` + conflict detection, `NOT_FOUND_IN_SOURCE`, `RAG_UNAVAILABLE` fallback).
