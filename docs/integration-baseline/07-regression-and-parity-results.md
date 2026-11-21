# 07 — Regression and Parity Results

**Date:** 2026-11-21  
**Branch:** `feat/integrated-research-baseline`

| Suite | Passed | Failed | Skipped | Notes |
| --- | ---: | ---: | ---: | --- |
| `pnpm typecheck` | 8/8 | 0 | 0 | All 5 workspace packages |
| `pnpm build` | 8/8 | 0 | 0 | All 5 workspace packages |
| `@signal-engine/core` | 101 | 0 | 0 | Includes `validation-parity.test.ts` & `risk-outcome-portfolio.spec.ts` |
| `@signal-engine/database` (`se-pg-test`) | 13 | 0 | 0 | `TEST_DATABASE_URL=postgres://test:test@127.0.0.1:15532/signal_test` |
| `@signal-engine/market-data` | 44 | 0 | 4 | `twelve-data.live.spec.ts` skipped (no live credit consumption) |
| `@signal-engine/api` | 23 | 0 | 0 | 4 test files |
| `@signal-engine/worker` | 35 | 0 | 0 | 3 test files |
| `services/research` (`pytest -q`) | 68 | 0 | 0 | Includes Parquet, vectorized screening, parity, and repaired `test_job_runner.py` |
