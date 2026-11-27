# 12 — Implementation Plan

## Execution Sequence

Work will proceed strictly in milestone order on branch `ops/final-deployment-signoff`, with small, logical commits per milestone and a dedicated report under `docs/milestones/milestone-<N>/REPORT.md` for each milestone:

1. **Milestone 1 (Market Data & Infra):**
   - `packages/market-data/src/index.ts`, `validation.ts`, `providers.spec.ts`
   - `packages/core/src/index.ts`
   - `apps/worker/src/ingestion.ts`
   - `apps/api/src/dashboard.controller.ts`, `dashboard.controller.spec.ts`
   - `docker-compose.yml`
2. **Milestone 2 (Signal Engine & MTF):**
   - `packages/core/src/strategies.ts`, `risk.ts`, `index.ts`
   - `packages/database/src/system-repository.ts`
   - `apps/worker/src/scanner.ts`
   - Unit tests + TS/Python parity check
3. **Milestone 3 (Outcome & Paper Tracking):**
   - `apps/worker/src/paper-tracker.ts`, `paper-tracker.spec.ts` (new), `scanner.ts`
   - `packages/core/src/trade-outcome.ts`, `shadow-tracker.ts`, `risk-outcome-portfolio.spec.ts`, `shadow-lifecycle.spec.ts`
4. **Milestone 4 (AI, News & Knowledge):**
   - `apps/worker/src/news-feeds.ts`, `intelligence-worker.spec.ts`
   - `packages/core/src/news-intelligence.ts`, `ai-engine.ts`, `deepseek-research.ts`, `trading-knowledge.ts`, `trading-knowledge.spec.ts`
   - `packages/database/src/intelligence-repository.ts`, `knowledge-repository.spec.ts` (new)
   - `apps/api/src/dashboard.controller.ts`
   - `scripts/ingest-knowledge-pack.mjs`
5. **Milestone 5 (Quant Research & Qualification):**
   - `packages/core/src/promotion-gate.ts`, `promotion-gate.spec.ts`
   - `services/research/signal_engine_research/validation.py`, `backtest.py`, `data_integrity.py`
   - `services/research/tests/test_strategy_validation.py`, `test_data_integrity.py` (new)
6. **Milestone 6 (Dashboard, Alerts & UX):**
   - `apps/api/src/dashboard.controller.ts`, `dashboard.ui.ts`, `docs.controller.ts`, `main.ts`
   - `tests/browser/dashboard.spec.mjs` (tested against an isolated ephemeral API server on `127.0.0.1` + `se-pg-test` if feasible, without touching staging/prod)
7. **Milestone 7 (Integrated Ops, Security & Readiness):**
   - `apps/worker/src/main.ts`, `queues.ts`, `monitoring.ts`, `telegram.ts`, `operational.spec.ts`
   - `apps/api/src/rate-limit.guard.ts`, `dashboard.guard.ts`, `operational-security.spec.ts`
   - `scripts/test-backup-restore-drill.sh`
   - Full verification suite (`pnpm build`, `pnpm typecheck`, `pnpm test`, `pytest`, parity, browser)
   - `docs/FINAL-SYSTEM-READINESS-REPORT.md`

## Safety Guardrails
- No `.env` or secret printing.
- No production or staging container modifications.
- No edits to `EXP-08` (`b62f70677f206c08`) or `EXP-09` (`f97254aabcaeb0b8`).
- `tradingExecution=false`, `autoApproveAllowed=false`, `0/6` strategies enabled/approved.
- Preserve `docs/forward-validation-and-shadow-qualification/11-comprehensive-operational-verification.md`.
