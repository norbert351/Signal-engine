# Research Validation Framework Test Report

**Date:** 2026-11-19  
**Branch:** `feat/research-validation-framework`

---

## 1. TypeScript Suite (`pnpm turbo run typecheck && pnpm turbo run build && pnpm turbo run test --concurrency=1`)

- **Typecheck (`8/8` tasks):** Passed across `@signal-engine/core`, `@signal-engine/database`, `@signal-engine/market-data`, `@signal-engine/api`, `@signal-engine/worker`.
- **Build (`5/5` tasks):** Passed across all 5 packages.
- **Vitest (`@signal-engine/core`, `@signal-engine/database`, `@signal-engine/market-data`, `@signal-engine/api`, `@signal-engine/worker`):**
  - `@signal-engine/core`: 8 test files passed (including `agent-evaluation.spec.ts` and `promotion-gate.spec.ts` — 58 tests total).
  - `@signal-engine/api`: 4 test files passed (including `research.controller.spec.ts`).
  - `@signal-engine/market-data`: 42 passed, 4 live Twelve Data tests skipped (no live Twelve Data API key in test env).
  - `@signal-engine/database` & `@signal-engine/worker`: All suites passed.

## 2. Python Research Suite (`pytest -q` in `signal-engine-staging-research:local`)

- **Total:** **48 passed, 0 failed** in `6.14s` across:
  - `tests/test_api.py`
  - `tests/test_backtest.py`
  - `tests/test_backtest_reliability.py` (new: limit fills, gap-through-stop, same-candle ambiguity, R-multiples, cost scenarios, dataset integrity, purged walk-forward, regime classification)
  - `tests/test_engine.py`
  - `tests/test_indicators.py`
  - `tests/test_knowledge.py`
  - `tests/test_strategies.py` (including parity fixtures)
  - `tests/test_strategy_validation.py` (new: hypothesis registry, source-derived rules, parameter sensitivity, validation pipeline)

## 3. Staging Database & Controller Verification

- Applied `0013_research_validation_framework.sql` to `signal-engine-staging-postgres`.
- Persisted and queried 3 hypotheses, 3 validation runs, 1 agent evaluation run (14/14 cases), and 3 promotion decisions via `ResearchController`.
- Verified all 6 v1 `strategy_configs` remain `enabled=false, approved=false` and `TONUSDT` remains `enabled=false`.
