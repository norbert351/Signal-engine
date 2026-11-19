# Signal Engine — Research Validation Framework Architecture Audit

**Date:** 2026-11-19  
**Branch:** `feat/research-validation-framework` (branched from `research/complete-trading-knowledge-integration` @ `c14cd8d`)  
**Scope:** Stage 0 Repository & Infrastructure Audit prior to Workstreams 1–4 implementation.

---

## 1. Executive Summary

Signal Engine already has a modular TypeScript monorepo (`packages/core`, `packages/database`, `packages/market-data`, `apps/api`, `apps/worker`) paired with a Python FastAPI research & backtesting service (`services/research/signal_engine_research`) and a PostgreSQL + Redis + BullMQ infrastructure.  
However, the existing research components are fragmented: backtest cost accounting lacks per-trade execution/R-multiple attribution and purged/embargoed walk-forward validation; source-derived candidates (`CTB-SR-PIN-ENGULF`, `WADE-SWEEP-BMS`) are not yet registered in a formal hypothesis registry or the Python strategy engine; multi-agent knowledge grounding has unit tests but no repeatable evaluation benchmark; and strategy promotion lacks an auditable, multi-dimensional gate.

All existing safety controls (`tradingExecution=false`, all 6 v1 strategies `enabled=false, approved=false`, `TONUSDT` disabled) are intact and verified in `signal-engine-staging-postgres`.

---

## 2. Existing Capabilities Inventory

| Area | Existing Implementation | Verified State |
|---|---|---|
| **Market Data & Validation** | `packages/market-data/src/validation.ts`, `providers.ts` (`BinanceUsdMProvider`, `TwelveDataProvider`) | `validateNormalizedCandle`, `normalizeCandles`, `findMissingCandles`, `isCandleStale`, `isForexMarketClosed` exist. |
| **Database Schema & Migrations** | `packages/database/src/schema.ts`, `drizzle/0001..0012` | 12 migrations applied; `market_candles`, `strategy_configs`, `backtest_runs`, `trading_knowledge_*`, `intelligence_reports` present. Staging DB also has `research_experiments`, `shadow_evaluations`, `ml_models` tables. |
| **Backtesting Service** | `services/research/signal_engine_research/backtest.py`, `engine.py`, `models.py`, `api.py` | Next-bar open fill, stop-first bar resolution, `CostModel`, `chronological_split()`, basic `walk_forward()`, `summarize()`, `breakdowns()`. |
| **Strategy Engine** | `packages/core/src/strategies.ts` & `services/research/signal_engine_research/strategies.py` | 6 v1 technical strategies with parity fixtures (`tests/parity/fixtures`). All 6 `enabled=false, approved=false` in staging. |
| **Knowledge & Intelligence Agents** | `TradingKnowledgeService`, `CentralIntelligenceService`, `AiProviderRegistry`, `intelligence-worker.ts`, `knowledge.py` | Hybrid lexical + deterministic embedding RAG over 614 chunks, 627 visual assets, 5 conflicts; `NOT_FOUND_IN_SOURCE` and `RAG_UNAVAILABLE` fallbacks. |
| **API & Dashboard** | `apps/api/src/*.controller.ts`, `docs.controller.ts` | Authenticated (`AdminGuard`) REST API + OpenAPI spec + 7-section HTML dashboard. |
| **Worker Queues** | `apps/worker/src/queues.ts`, `backtests.ts` | BullMQ queues (`backtests`, `market-ingestion`, `intelligence-*`), retry/progress tracking, explicit cost validation. |

---

## 3. Baseline Test & Staging Data Verification

- **TypeScript (`pnpm turbo run typecheck && pnpm turbo run test --concurrency=1`):** All 8 Turbo tasks passed (`@signal-engine/core`: 52/52 tests; `@signal-engine/market-data`: 42 passed, 4 live Twelve Data tests skipped; `@signal-engine/database`, `@signal-engine/api`, `@signal-engine/worker` all passed).
- **Python (`services/research` pytest in `signal-engine-staging-research`):** 38 passed, 1 failed (`test_each_parity_fixture_is_no_lookahead_and_ignores_incomplete_bars` due to container mount depth `parents[3]` resolving outside `/app`).
- **Staging Candle Coverage (`signal-engine-staging-postgres`):**
  - 4 active research symbols (`BTCUSDT`, `ETHUSDT`, `BNBUSDT`, `SOLUSDT`) across 6 timeframes:
    - `1d`: 301 candles (`2026-01-22` to `2026-11-18`)
    - `4h`: 310 candles (`2026-09-28` to `2026-11-18`)
    - `1h`: 340 candles (`2026-11-04` to `2026-11-18`)
    - `15m`: 464 candles (`2026-11-14` to `2026-11-19`)
    - `5m`: 794 candles (`2026-11-16` to `2026-11-19`)
    - `1m`: 2773–2774 candles (`2026-11-17` to `2026-11-19`)
  - Forex/Gold (`EUR_USD`, `GBP_USD`, `USD_JPY`, `EUR_JPY`, `XAU_USD`) have 0 candles in staging.

---

## 4. Identified Gaps & Implementation Defects

### Workstream 1: Backtesting & Cost Simulation
1. **No separated market vs. simulated execution prices:** `simulate()` sets `entry = entry_bar.open` and deducts costs post-hoc in `net_return()`, instead of modeling entry/exit spread+slippage, limit-fill evidence, and gap-through-stop execution.
2. **Silent same-candle ambiguity:** Stop-first resolution is applied without counting or flagging `ambiguous_bars`.
3. **Unused `risk_fraction` & missing per-trade R attribution:** `Setup.risk_fraction` is ignored in PnL/equity calculation; `Trade` lacks `gross_pnl`, `entry_cost`, `exit_cost`, `total_cost`, `net_pnl`, `gross_r`, `net_r`, `cost_pct_of_risk`.
4. **No purging or embargo in `walk_forward()`:** Existing `walk_forward()` slices bars into non-overlapping chunks without purged training/test windows or embargo bars.
5. **Missing cost scenarios & dataset integrity metadata:** No `optimistic` / `base` / `conservative` / `stress` presets, no dataset version hash, and `loadBacktestCandles()` does not report gap/duplicate/outlier checks.
6. **Missing summary metrics:** `break_even_trades`, `median_holding_hours`, `recovery_factor`, `total_transaction_costs`, `cost_to_gross_profit_ratio`, `long_vs_short`, `by_regime`, `gross_expectancy`, `net_expectancy`, `average_r`.

### Workstream 2: Strategy Hypothesis Validation
1. **Unregistered source-derived strategies:** `CTB-SR-PIN-ENGULF`, `WADE-SWEEP-BMS`, and `EMP-DAY-1` exist in `docs/source-derived-rule-specifications.md` but are not registered in `strategies.py` or a formal Hypothesis Registry.
2. **Short historical window in staging:** `5m`/`15m` staging history is ~2.7–4.8 days, causing insufficient OOS sample sizes (6–17 trades).
3. **No automated parameter sensitivity, regime attribution, or baseline comparison pipeline.**

### Workstream 3: Multi-Agent Knowledge Evaluation
1. **No benchmark dataset or automated scorecard:** No versioned Q&A/scenario dataset covering the 6 PDFs + visual assets + 5 conflicts + `NOT_FOUND_IN_SOURCE` + safety invariants.
2. **No quantitative retrieval/grounding metrics:** Missing `Precision@K`, `Recall@K`, `MRR`, `citation_precision`, `unsupported_claim_rate`, and lexical vs. semantic comparison.

### Workstream 4: Central Research Ranking & Promotion Gate
1. **Minimal approval check only:** `admin-repository.ts` only checks `MIN_TOTAL_TRADES=30` and `MIN_OOS_TRADES=10` (below the required 100 total / 30 OOS / PF >= 1.15 / DD <= 20% gates).
2. **No promotion state machine, multi-dimensional evidence persistence, or candidate ranking API/dashboard.**

---

## 5. Implementation Plan (Reusing Existing Services)

1. **Database (`packages/database`):** Add migration `0013_research_validation_framework.sql` (non-destructive, additive tables for `research_hypotheses`, `research_validation_runs`, `agent_evaluation_runs`, `research_promotion_decisions`, `dataset_snapshots`) and Drizzle schema + repository methods. Preserve existing `research_experiments`, `backtest_runs`, `strategy_configs`, and `trading_knowledge_*` tables.
2. **Python Research Service (`services/research`):** Upgrade `models.py`, `engine.py`, `backtest.py`, `strategies.py`, and add `data_integrity.py`, `validation.py`, `hypotheses.py`, `agent_eval.py`, `promotion.py`, and new endpoints in `api.py`.
3. **Core & Market-Data (`packages/core`, `packages/market-data`):** Add dataset integrity/versioning helpers in `packages/market-data`, and TypeScript contracts + `AgentEvaluationService` + `ResearchPromotionGateService` in `packages/core` reusing `TradingKnowledgeService`, `CentralIntelligenceService`, and `AiProviderRegistry`.
4. **API, Worker & Dashboard (`apps/api`, `apps/worker`):** Add authenticated `/research/*` endpoints (`hypotheses`, `validate`, `agent-evals`, `promotion/evaluate`, `promotion/rankings`, `datasets/audit`), BullMQ async job support where appropriate, and extend `/api/v1/dashboard` with real stored Backtesting, Strategy Research, Agent Evaluation, and Research Promotion views.
