# Research Validation Framework Integration Report

**Date:** 2026-11-19  
**Branch:** `feat/research-validation-framework` (from `c14cd8d`)

---

## 1. End-to-End Architecture

All four workstreams are connected without circular dependencies or duplicate engines:

1. **Database Layer (`packages/database`):**
   - Migration `0013_research_validation_framework.sql` (applied additively to `signal-engine-staging-postgres`) adds `research_hypotheses`, `research_validation_runs`, `agent_evaluation_runs`, and `research_promotion_decisions`.
   - Repository (`research-repository.ts`) provides typed persistence and query methods alongside existing `backtest-repository.ts` and `knowledge-repository.ts`.

2. **Research & Backtesting Engine (`services/research/signal_engine_research`):**
   - `data_integrity.py` -> `backtest.py` -> `source_strategies.py` / `strategies.py` -> `hypotheses.py` -> `validation.py` -> `api.py`.
   - `POST /backtests` remains backwards-compatible with `apps/worker/src/backtests.ts` while enriching outputs with `datasetIntegrity`, `costScenarios`, and `purgedWalkForward`.
   - `GET /hypotheses` and `POST /hypotheses/{id}/validate` expose the full validation pipeline.

3. **Core Intelligence & Promotion Layer (`packages/core`):**
   - `AgentEvaluationService` (`agent-evaluation.ts`) reuses `TradingKnowledgeService` and `CentralIntelligenceService`.
   - `ResearchPromotionGateService` (`promotion-gate.ts`) evaluates multi-dimensional evidence and produces auditable `RESEARCH_PASS` / `FAILED` / `INSUFFICIENT_SAMPLE` decisions with `autoActivateAllowed: false`.

4. **API & Dashboard (`apps/api`):**
   - `ResearchController` (`research.controller.ts`) exposes `/research/hypotheses`, `/research/validations`, `/research/agent-evals`, `/research/agent-evals/run`, `/research/promotion/evaluate`, `/research/promotion/rankings`, `/research/promotion/decisions`.
   - `DocsController` (`docs.controller.ts`) extends `/api/v1/dashboard` with tabs `8. Backtesting`, `9. Strategy Research`, `10. Agent Evaluation`, and `11. Research Promotion` backed by stored database records.
