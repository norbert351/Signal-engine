# Backtest Persistence Investigation Report

**Date:** 2026-11-19  
**Branch:** `feat/research-integrity-audit` (from `84b4652`)  
**Scope:** Stage 2 — Investigation of `GET /api/v1/research/backtests` returning zero records & end-to-end backtest persistence verification

---

## 1. Executive Summary

Investigation of the live staging environment (`signal-engine-staging-*` on `127.0.0.1:4401`) established three distinct facts:

1. **Route Mismatch (`404 Not Found`):** `GET /api/v1/research/backtests` is **not** a registered route in `apps/api/src/research.controller.ts`, so calling it returns HTTP `404` (`{"message":"Cannot GET /api/v1/research/backtests","error":"Not Found","statusCode":404}`). The actual backtest listing endpoint is `GET /api/v1/backtests` (`apps/api/src/backtests.controller.ts`), which returns `{"data":[],"total":0}`.
2. **Zero Queued/Executed Backtests in `backtest_runs`:** `SELECT count(*) FROM backtest_runs` in `signal_engine_staging` is **`0`**. No backtest has ever been submitted through `POST /api/v1/backtests` in staging.
3. **Research Validations Bypassed `backtest_runs`:** The 3 candidate validations (`EMP-DAY-1`, `CTB-SR-PIN-ENGULF`, `WADE-SWEEP-BMS`) were executed directly in Python (`scripts/run_phase8_research_validation.py`) and persisted to `research_validation_runs` (3 rows) and `research_promotion_decisions` (3 rows) via `/api/v1/research/validations` and `/api/v1/research/promotion/evaluate`, rather than through the `backtest_runs` queue.

A controlled isolated verification experiment was executed against `se-pg-test` using real `BTCUSDT` `1h`/`4h` historical candles exported from staging and the live `signal-engine-staging-research` FastAPI service (`POST /backtests`), confirming that the full request -> worker claim -> research execution -> PostgreSQL persistence -> API repository retrieval pipeline functions end-to-end.

---

## 2. Diagnostic Checklist Results

| Question | Finding | Evidence |
|---|---|---|
| **Have backtests actually been executed?** | **No** (via `backtest_runs`); **Yes** (via `research_validation_runs`). | Staging DB: `backtest_runs = 0`, `research_validation_runs = 3`, `research_promotion_decisions = 3`, `market_candles = 42,049`. |
| **Are backtest jobs registered and processed?** | **Yes.** | `apps/worker/src/main.ts:222-226` registers `Worker("backtests", ...)` and repeatable job `repeat-backtests` every `BACKTEST_INTERVAL_MS` (30,000 ms). |
| **Are BullMQ workers consuming the relevant jobs?** | **Yes.** | `signal-engine-staging-worker-backtests` is `Up (healthy)`; `signal-engine-staging-redis` shows `bull:backtests:repeat`, `bull:backtests:completed`, `bull:backtests:stalled-check`. |
| **Does the backtesting service (`services/research`) persist results?** | **No (stateless by design).** | `POST /backtests` in `services/research/signal_engine_research/api.py:97` computes metrics and returns JSON; persistence is the responsibility of `apps/worker/src/backtests.ts` (`finishBacktest`). |
| **Are database repositories correctly connected?** | **Yes.** | `apps/api/src/backtests.controller.ts` uses `createBacktest` / `listBacktests` from `@signal-engine/database/admin-repository`; `apps/worker/src/backtests.ts` uses `claimQueuedBacktests`, `loadBacktestCandles`, `updateBacktestProgress`, `finishBacktest` from `@signal-engine/database/backtest-repository`. |
| **Does the API query use the correct tables and filters?** | **Yes** for `/api/v1/backtests`; **`/api/v1/research/backtests` does not exist.** | `BacktestsController` (`@Controller("backtests")`) queries `backtest_runs`. `ResearchController` (`@Controller("research")`) exposes `/candidates`, `/hypotheses`, `/validations`, `/agent-evals`, `/promotion/decisions`, `/promotion/rankings`, `/promotion/evaluate` — no `/backtests` route. |
| **Are records written to a different DB or environment?** | **No.** | Staging API (`signal-engine-staging-api`) and staging worker (`signal-engine-staging-worker-backtests`) both connect to `signal-engine-staging-postgres` (`signal_engine_staging`). |
| **Are completed jobs discarded or not recorded?** | **No.** | BullMQ `repeat-backtests` ticks poll `claimQueuedBacktests(3)` in PostgreSQL every 30s; when `backtest_runs` has no `status = 'queued'` rows, 0 jobs are claimed and nothing is discarded. |

---

## 3. Live Staging Endpoint & Database Evidence

```bash
curl -sS http://127.0.0.1:4401/api/v1/research/backtests
# {"message":"Cannot GET /api/v1/research/backtests","error":"Not Found","statusCode":404}

curl -sS http://127.0.0.1:4401/api/v1/backtests
# {"data":[],"total":0}
```

Staging PostgreSQL counts (`signal-engine-staging-postgres`, DB `signal_engine_staging`, user `signal_staging`):

```sql
SELECT count(*) AS backtest_runs FROM backtest_runs;                -- 0
SELECT count(*) AS research_validation_runs FROM research_validation_runs; -- 3
SELECT count(*) AS research_hypotheses FROM research_hypotheses;  -- 3
SELECT count(*) AS research_promotion_decisions FROM research_promotion_decisions; -- 3
SELECT count(*) AS market_candles FROM market_candles;              -- 42049
```

---

## 4. Controlled Isolated Verification Experiment

To trace one complete backtest from request through execution, persistence, and API retrieval **without modifying `signal_engine_staging`**, we ran a controlled verification experiment against `se-pg-test` (`postgres://test:test@127.0.0.1:15532/signal_test`):

1. **Historical Data:** Exported real staging `BTCUSDT` candles (`2,166` `1h` bars + `1,080` `4h` bars = `3,246` candles) from `signal_engine_staging` and loaded them into `se-pg-test`.
2. **Request (`createBacktest`):** Queued `ctb-sr-pin-engulf` v1 on `1h` (trend `4h`) with explicit costs `{ fee_bps_per_side: 5, spread_bps: 2, slippage_bps: 2, funding_bps_per_8h: 1 }` and label `experimentLabel: "VERIFICATION_EXPERIMENT_ISOLATED_TEST_DB"`.
   - Queued run ID: `da824f3b-4b8c-492f-8db5-c998fa1c47ab`
3. **Worker Execution (`processBacktests` -> `signal-engine-staging-research`):**
   - `claimQueuedBacktests(3)` claimed `1` job.
   - `loadBacktestCandles` loaded `1h` and `4h` bars from `se-pg-test`.
   - `postBacktest("http://172.23.0.10:8000", ...)` executed on `signal-engine-staging-research`.
   - `validateEffectiveAssumptions` verified explicit costs (`version: "costs-v1"`, `explicit: true`, `datasetVersion: "a2775491de0360c5"`, `dataQualityStatus: "VALID"`).
   - `finishBacktest` persisted `status: "completed"` with `attempts: 1`.
4. **API Retrieval (`listBacktests`):**
   - Returned `da824f3b-4b8c-492f-8db5-c998fa1c47ab` with `status: "completed"`, `legacyCostDataUnverified: false`, `overallMetrics.trades: 106` (`profit_factor: 0.8098`, `net_expectancy: -0.000720`), `oosMetrics.trades: 20` (`profit_factor: 1.9966`, `net_expectancy: 0.003016`).

*(Note: During initial setup of this experiment, an unreachable local URL `127.0.0.1:18000` also verified the worker's failure classification and retry persistence path: `status: "failed"`, `failureClassification: "transient_infrastructure"`, `attempts: 2`.)*

---

## 5. Conclusions

- The backtest execution and persistence pipeline (`POST /api/v1/backtests` -> `backtest_runs` -> `processBacktests()` -> `services/research` `/backtests` -> `finishBacktest()` -> `GET /api/v1/backtests`) is **healthy and operational**.
- Staging `backtest_runs` is empty solely because Phase 8 candidate validations were run via `scripts/run_phase8_research_validation.py` into `research_validation_runs` rather than queued as `backtest_runs` jobs, and `GET /api/v1/research/backtests` is a non-existent route (`404`).
