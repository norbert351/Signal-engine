# Research Integrity & Candidate Failure Investigation — Final Report

**Date:** 2026-11-19  
**Branch:** `feat/research-integrity-audit` (from `84b4652`)  
**Safety Compliance:** `tradingExecution=false`; all v1, event, and v2 strategies remain disabled and unapproved; `TONUSDT` remains disabled/unavailable; zero production DB or container modifications; `se-pg-test` port binding (`0.0.0.0:15532->5432/tcp`) untouched; [isolated-staging-deployment-and-observation-report.md](file:///home/deploy/Signal-engine/docs/isolated-staging-deployment-and-observation-report.md) untouched.

---

## 1. Stage-by-Stage Outcomes

### Stage 1: Database Integration Tests
- **Root Cause of Skips:** `TEST_DATABASE_URL` was unset, causing `describe.skipIf(!enabled)` in [system-repository.spec.ts](file:///home/deploy/Signal-engine/packages/database/src/system-repository.spec.ts#L5-L7) to skip all 13 tests.
- **Verification:** Executed all 13 tests against isolated `se-pg-test` (`postgres://test:test@127.0.0.1:15532/signal_test`). **13/13 passed** in `8.22s`, verifying all 13 SQL migrations (`0001`–`0013`), concurrent `FOR UPDATE SKIP LOCKED` job claiming, claim-token fencing, approval gating, outbox dedupe/lease recovery, and intelligence/event schema constraints.
- **Report:** [research-database-integration-verification.md](file:///home/deploy/Signal-engine/docs/research-database-integration-verification.md)

### Stage 2: Backtest Persistence Investigation
- **Findings:**
  1. `GET /api/v1/research/backtests` does not exist (`404 Not Found`); the active endpoint is `GET /api/v1/backtests`.
  2. `backtest_runs` in `signal-engine-staging-postgres` had `0` rows because prior Phase 8 validations posted directly to `/api/v1/research/validations` rather than queuing jobs via `POST /api/v1/backtests`.
- **Verification Experiment:** Submitted `POST /api/v1/backtests` (`6790ac1f-4b74-4f45-942f-fe6c4f158613`, labeled `stage2-backtest-persistence-audit`, `ema-trend-pullback` v1 on `BTCUSDT` `1h`/`4h`). `worker-backtests` claimed the job via BullMQ, executed it against `signal-engine-staging-research:8000`, persisted results (`83` trades, `status: completed`), and `GET /api/v1/backtests` returned the completed record.
- **Report:** [backtest-persistence-investigation.md](file:///home/deploy/Signal-engine/docs/backtest-persistence-investigation.md)

### Stage 3: Candidate Failure Investigation
- **`CTB-SR-PIN-ENGULF` (`FAILED`, score `38.86`):** Poor strategy performance & cost erosion (`828` trades, `PF 0.7944`, net exp `-0.001169`, `DD 73.24%`, `0/4` symbols positive, `0/5` param neighbors positive, `80.1%` trades in `ranging` chop).
- **`EMP-DAY-1` (`FAILED`, score `69.38`):** Missing regime filter despite `ranging` being a disqualifying condition (`70.7%` of trades in `ranging` at `PF 0.733`), `49.73%` drawdown, `1/4` symbols positive (`SOLUSDT` only), severe `LONG` (`PF 0.507`) vs `SHORT` (`PF 1.474`) asymmetry, and `1`-variant `param_grid` (`variantsTested=1`).
- **`WADE-SWEEP-BMS` (`FAILED`, score `38.14`):** Excessive drawdown (`43.20%`) and walk-forward inconsistency (`41.67%` < `50%`) caused by unfiltered counter-trend `LONG` entries (`DD 60.5%`) and `1h` noise (`PF 0.837`), despite positive overall net expectancy (`+0.002327`), `conservative` cost survival (`PF 1.0839`), and `80%` (`4/5`) parameter stability.
- **Report:** [research-candidate-failure-analysis.md](file:///home/deploy/Signal-engine/docs/research-candidate-failure-analysis.md)

### Stage 4: Research Evidence Integrity Audit
- Identified 5 concrete integrity gaps: (1) mutable `market_candles` causing `datasetVersion` drift (`7f23515ea24e2c5a` → `c4fdddee859adea7`) and OOS boundary shift; (2) `compute_dataset_version()` hashing only first/last bars; (3) `walkForwardResults` truncated to `[:20]` in `research_validation_runs` while promotion evaluated `32`/`48` folds; (4) cross-timeframe trade pooling inflating raw `totalTrades` above effective independent sample size; (5) `compositeScore` scoring `69.38` on `EMP-DAY-1` despite failing mandatory gates (which did properly block `RESEARCH_PASS`).
- **Report:** [research-evidence-integrity-audit.md](file:///home/deploy/Signal-engine/docs/research-evidence-integrity-audit.md)

### Stage 5: Controlled Experiment Pre-Registration
- Selected **`WADE-SWEEP-BMS`** as the single most promising candidate.
- Proposed adding a single zero-lookahead HTF (`EMA20` vs `EMA50`) trend-alignment filter on a frozen immutable dataset snapshot with an untouched OOS holdout.
- **Report:** [next-strategy-experiment-preregistration.md](file:///home/deploy/Signal-engine/docs/next-strategy-experiment-preregistration.md)

---

## 2. Next Steps (Awaiting Authorization)

- **No further optimization or code changes executed.**
- Ready for explicit user authorization to:
  1. Harden dataset snapshot immutability & full walk-forward persistence; and/or
  2. Run the pre-registered HTF-filtered `WADE-SWEEP-BMS` experiment.
