# Research Integrity & Candidate Failure Investigation — Final Report

**Date:** 2026-11-19  
**Branch:** `feat/research-integrity-audit` (from `84b4652`)  
**Scope:** Stages 1–6 Comprehensive Verification, Persistence Audit, Candidate Failure Diagnosis, Evidence Integrity Audit, and Next Experiment Pre-Registration

---

## 1. Deliverables Produced

1. [research-database-integration-verification.md](file:///home/deploy/Signal-engine/docs/research-database-integration-verification.md) — Stage 1 DB integration verification
2. [backtest-persistence-investigation.md](file:///home/deploy/Signal-engine/docs/backtest-persistence-investigation.md) — Stage 2 backtest persistence & pipeline trace
3. [research-candidate-failure-analysis.md](file:///home/deploy/Signal-engine/docs/research-candidate-failure-analysis.md) — Stage 3 candidate failure analysis (`EMP-DAY-1`, `CTB-SR-PIN-ENGULF`, `WADE-SWEEP-BMS`)
4. [research-evidence-integrity-audit.md](file:///home/deploy/Signal-engine/docs/research-evidence-integrity-audit.md) — Stage 4 evidence & promotion gate audit
5. [next-strategy-experiment-preregistration.md](file:///home/deploy/Signal-engine/docs/next-strategy-experiment-preregistration.md) — Stage 5 pre-registered next experiment (`WADE-SWEEP-BMS` 4h + 1d HTF)

---

## 2. Key Findings Summary

### Stage 1: Database Integration Tests
- **Why skipped:** `TEST_DATABASE_URL` is unset in default runs, and `system-repository.spec.ts:5-7` enforces both presence of `TEST_DATABASE_URL` and `/test/i` in the URL pathname (blocking accidental execution against production `signal_engine` or staging `signal_engine_staging`).
- **Verification:** Running against isolated container `se-pg-test` (`postgres://test:test@127.0.0.1:15532/signal_test`) passed **13/13** tests (`0` failed, `0` skipped, `13.64s`), creating **52** tables across migrations `0001`–`0013`.

### Stage 2: Backtest Persistence Investigation
- `GET /api/v1/research/backtests` is **not** a registered route (`404 Not Found`); the backtests endpoint is `GET /api/v1/backtests`, which returns `{"data":[],"total":0}` because `backtest_runs` in `signal_engine_staging` has `0` rows.
- BullMQ `repeat-backtests` jobs and `signal-engine-staging-worker-backtests` are healthy and running, but Phase 8 candidate validations were executed via `scripts/run_phase8_research_validation.py` directly into `research_validation_runs` (3 rows) and `research_promotion_decisions` (3 rows), bypassing `backtest_runs`.
- **Controlled Isolated Verification Experiment (`se-pg-test`):** Queued `ctb-sr-pin-engulf` (`da824f3b-4b8c-492f-8db5-c998fa1c47ab`) using `3,246` exported staging `BTCUSDT` (`1h`/`4h`) candles -> claimed by `processBacktests()` -> executed on `signal-engine-staging-research` (`http://172.23.0.10:8000/backtests`) -> persisted `status="completed"` with verified `costs-v1` -> retrieved via `listBacktests()`.

### Stage 3: Candidate Failure Analysis
- **`EMP-DAY-1` (`FAILED`, score `69.38`):** Failed `max_drawdown` (`49.73%`) and `walk_forward_consistency` (`46.88%`). Caused by an implementation bug in `eval_emp_day_1` (`d_prev = k_prev` disables true K/D crossover), missing `ranging`/`low_volatility` filter (`75.3%` of trades in chop), `1/4` symbol concentration (`SOLUSDT` only), and a `1`-variant parameter grid.
- **`CTB-SR-PIN-ENGULF` (`FAILED`, score `38.86`):** Failed `overall_profit_factor` (`0.7944`), `max_drawdown` (`73.24%`), and `walk_forward_consistency` (`31.25%`). Structural negative net expectancy (`-0.001169`), `0/4` symbols profitable, `0/5` train grid variants positive, `34.33%` of gross profit consumed by costs, `80.1%` trades in `ranging` chop.
- **`WADE-SWEEP-BMS` (`FAILED`, score `38.14`):** Failed `max_drawdown` (`43.20%`) and `walk_forward_consistency` (`41.67%`), **but** is the only candidate with positive overall PF (`1.1703`), positive OOS PF (`1.1714`), positive conservative-cost expectancy (`+0.001204`), and `4/5` (`80%`) train grid stability. Failure is concentrated in `1h` (`PF 0.8378`, `DD 42.39%`) vs strong `4h` (`PF 1.9272`, `DD 18.88%`).

### Stage 4: Research Evidence Audit
- Mandatory gates remain strict blocking conditions (`EMP-DAY-1` scored `69.38` on OOS PF/expectancy yet remained `FAILED` and ranked below passing tiers).
- Five provenance/reproducibility gaps identified: (1) `compute_dataset_version` only hashes endpoints + count, (2) live `market_candles` drifts across time (`828->830` and `226->227` trades 6.5h later), (3) `research_validation_runs` truncates `walk_forward_results` to `20` folds and omits `breakdowns`, (4) cross-timeframe pooling (`15m`+`1h`+`4h`) causes trade overlap, and (5) raw trade counts overstate effective independent sample size.

### Stage 5: Pre-Registered Next Experiment
- Proposed `WADE-SWEEP-BMS-4H-HTF-V2` (`4h` only + `1d` EMA20/50 alignment + `48`-bar hold cap) on `24` months of `binance_usdm` data with a locked `6`-month untouched OOS holdout. **Awaiting explicit authorization.**

---

## 3. Test & Safety Verification Summary

| Check | Result |
|---|---|
| `@signal-engine/database` integration (`se-pg-test`) | **13 passed, 0 failed, 0 skipped** (`13.64s`) |
| `@signal-engine/core` unit tests | **58 passed, 0 failed** (`5.77s`) |
| `@signal-engine/api` unit tests | **22 passed, 0 failed** (`7.52s`) |
| `@signal-engine/worker` unit tests | **35 passed, 0 failed** (`10.17s`) |
| `services/research` pytest (in container, excl. host-path `test_knowledge.py`) | **44 passed, 1 failed** (`test_each_parity_fixture_is_no_lookahead_and_ignores_incomplete_bars` failed on `parents[3]` container path) |
| Staging `tradingExecution` (`/api/v1/health`) | **`false`** |
| Staging `strategy_configs` (`6` total) & `event_strategy_configs` (`3` total) | **`0` enabled, `0` approved** |
| Staging `TONUSDT` | **`enabled=false`, `available=false`** |
| `docs/isolated-staging-deployment-and-observation-report.md` | **Untouched** |
| `se-pg-test` port binding | **Untouched (`0.0.0.0:15532->5432/tcp`)** |
