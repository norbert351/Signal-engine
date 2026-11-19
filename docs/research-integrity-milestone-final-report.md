# Research Integrity & Candidate Failure Investigation — Final Report (Stage 6)

**Date:** 2026-11-19  
**Starting Commit:** `84b4652` (`feat/research-evidence-engine`)  
**Branch:** `feat/research-integrity-audit`  
**Status:** Audit & Pre-Registration Complete — **Awaiting authorization before executing the next optimization experiment or merging**

---

## 1. Deliverables Produced

1. [`docs/research-database-integration-verification.md`](file:///home/deploy/Signal-engine/docs/research-database-integration-verification.md) — Stage 1 database integration test verification (`13/13` passed on `se-pg-test`).
2. [`docs/backtest-persistence-investigation.md`](file:///home/deploy/Signal-engine/docs/backtest-persistence-investigation.md) — Stage 2 root-cause investigation of `GET /api/v1/research/backtests` (`404`) and `GET /api/v1/backtests` (`0` rows) plus isolated E2E backtest trace.
3. [`docs/research-candidate-failure-analysis.md`](file:///home/deploy/Signal-engine/docs/research-candidate-failure-analysis.md) — Stage 3 detailed failure analysis of `EMP-DAY-1`, `CTB-SR-PIN-ENGULF`, and `WADE-SWEEP-BMS`.
4. [`docs/research-evidence-integrity-audit.md`](file:///home/deploy/Signal-engine/docs/research-evidence-integrity-audit.md) — Stage 4 audit of dataset immutability, provenance, OOS isolation, trade overlap, and promotion gate scoring.
5. [`docs/next-strategy-experiment-preregistration.md`](file:///home/deploy/Signal-engine/docs/next-strategy-experiment-preregistration.md) — Stage 5 controlled pre-registration proposal for `WADE-SWEEP-BMS`.

---

## 2. Summary of Key Findings

### Stage 1: Database Integration Tests
- **Why skipped:** `packages/database/src/system-repository.spec.ts` skips unless `TEST_DATABASE_URL` is set and its pathname matches `/test/i`.
- **Verification:** Ran `db:migrate` (twice for idempotency across all `13` SQL migrations) and `pnpm --filter @signal-engine/database test` against isolated `se-pg-test` (`postgres://test:test@127.0.0.1:15532/signal_test`). All **13/13** integration tests passed.
- **Safety:** Confirmed `TEST_DATABASE_URL` isolation and `/test/i` pathname guard prevent accidental execution against production or staging databases.

### Stage 2: Backtest Persistence Investigation
- **Root causes:**
  1. `GET /api/v1/research/backtests` does not exist in `ResearchController` (returns HTTP `404`). The operational endpoint is `GET /api/v1/backtests` (`backtest_runs`), and research validations live at `GET /api/v1/research/validations` (`research_validation_runs`).
  2. `backtest_runs` has `0` rows in staging because no operational backtest was ever queued via `POST /api/v1/backtests`; Phase 8 validations were posted directly to `research_validation_runs`.
  3. BullMQ (`bull:backtests`, `repeat-backtests`, `count=110`, `0` failed) and `signal-engine-staging-worker-backtests` are healthy and polling every 30s (`{"claimed":0,"completed":0,"failed":0,"stale":0}`).
- **Controlled E2E Verification (`se-pg-test`):** Seeded `3,248` real historical `BTCUSDT` (`1h`/`4h`) candles exported from staging, queued `ema-trend-pullback` via `createBacktest()`, executed `processBacktests()` against `signal-engine-staging-research` (`http://172.23.0.10:8000/backtests`), and retrieved the completed record via `listBacktests()` (`97` overall trades, `25` OOS trades, `legacyCostDataUnverified: false`).

### Stage 3: Candidate Failure Analysis
- **`EMP-DAY-1` (`FAILED`, score `69.38`):** `49.73%` max DD (`> 20%`), `15/32 = 46.88%` WF (`< 50%`), `1/4` symbols positive (`SOLUSDT` only), `75.3%` of trades in disqualifying `ranging`/`low_volatility` regimes (no filter implemented), Stoch RSI K/D crossover math bug (`d_prev == k_prev`), and untested `1/1` parameter grid.
- **`CTB-SR-PIN-ENGULF` (`FAILED`, score `38.86`):** Overall net PF `0.7944` (`< 1.0`), `73.24%` max DD, `15/48 = 31.25%` WF, `0/4` symbols positive, `0/5` parameter grid positive, negative even under `optimistic` costs (`PF 0.9822`). Thin gross edge (`+0.000592`) is overwhelmed by transaction costs on `15m` (`PF 0.499`) and `ranging` markets (`80.1%` of trades).
- **`WADE-SWEEP-BMS` (`FAILED`, score `38.14`):** `43.20%` max DD (`> 20%`) and `20/48 = 41.67%` WF (`< 50%`), driven by `1h` (`PF 0.837`, DD `42.3%`) and `BNBUSDT`/`BTCUSDT` losses. **However**, it is the only candidate with positive net expectancy overall (`+0.002327`, PF `1.1703`) and OOS (`+0.002604`, PF `1.1714`), positive `conservative` cost expectancy (`+0.001204`), and `4/5` (`80%`) positive parameter grid neighbors.

### Stage 4: Research Evidence Audit
- Mandatory gates in `ResearchPromotionGateService` **do** block promotion (`FAILED` / `INSUFFICIENT_SAMPLE` cannot be bypassed by score), **but** `compositeScore` can still reach `60–80/100` on failed strategies (e.g., `EMP-DAY-1` at `69.38`) because `60/100` points come solely from OOS PF/expectancy.
- Identified persistence/provenance gaps: `research_validation_runs` truncates `walkForwardResults` to `20` folds, omits `datasetReports` and `breakdowns`, and `compute_dataset_version()` hashes only length + first/last bar without an immutable snapshot cutoff.

### Stage 5: Next Experiment Pre-Registration
- **Selected Candidate:** `WADE-SWEEP-BMS` (`WADE-SWEEP-BMS-v1.1-HTF-FILTER`) — pre-registered HTF `EMA(20)/EMA(50)` alignment + `4h`/`15m` timeframe ablation, evaluated on an immutable snapshot with an untouched forward/held-out OOS window.

---

## 3. Verification Test Summary

- `@signal-engine/database`: **13/13** passed (`TEST_DATABASE_URL` -> `se-pg-test`)
- `@signal-engine/core`: **58/58** passed (`8` files)
- `@signal-engine/api`: **22/22** passed (`4` files)
- `@signal-engine/worker`: **35/35** passed (`3` files)

---

## 4. Safety Invariants Confirmed

- `tradingExecution=false`; all v1, event, and v2 strategies remain disabled and unapproved.
- `TONUSDT` remains disabled and unavailable.
- Production database, production containers, `signal_engine_staging` data, `se-pg-test` port binding, and `docs/isolated-staging-deployment-and-observation-report.md` were all preserved untouched.
