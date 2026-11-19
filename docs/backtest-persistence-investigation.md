# Backtest Persistence Investigation

**Date:** 2026-11-19  
**Target Environment:** Isolated Staging (`127.0.0.1:4401`, `signal-engine-staging-*`)  
**Starting Commit:** `84b4652`

---

## 1. Executive Summary

Investigation of the staging backtest pipeline revealed two distinct reasons why `GET /api/v1/research/backtests` returned no records:
1. **Route Mismatch (`404 Not Found`):** `GET /api/v1/research/backtests` does **not** exist in [research.controller.ts](file:///home/deploy/Signal-engine/apps/api/src/research.controller.ts). The actual backtest endpoint is `GET /api/v1/backtests` (and `POST /api/v1/backtests`) in [backtests.controller.ts](file:///home/deploy/Signal-engine/apps/api/src/backtests.controller.ts#L16-L28).
2. **Zero Queued/Executed `backtest_runs`:** `GET /api/v1/backtests` returned `{"data":[],"total":0}` because the `backtest_runs` table in `signal-engine-staging-postgres` had `0` rows. Prior Phase 8 research validations were executed directly via [run_phase8_research_validation.py](file:///home/deploy/Signal-engine/scripts/run_phase8_research_validation.py) and persisted to `research_validation_runs` (3 rows) via `POST /api/v1/research/validations`, bypassing `POST /api/v1/backtests` and `backtest_runs`.

To verify the full asynchronous backtest pipeline end-to-end, a single controlled verification experiment was executed on staging using existing historical `BTCUSDT` `1h`/`4h` candles. The job transitioned `queued` → `running` → `completed` in ~35 seconds and is now retrievable via `GET /api/v1/backtests`.

---

## 2. Component-by-Component Audit

| Check | Status | Evidence |
|---|---|---|
| **API Route** | `404` on `/research/backtests`; `200` on `/backtests` | `curl -s http://127.0.0.1:4401/api/v1/research/backtests` → `Cannot GET /api/v1/research/backtests`; `GET /api/v1/backtests` → `{"data":[],"total":0}` initially |
| **Database (`backtest_runs`)** | Connected; initially `0` rows | `SELECT count(*) FROM backtest_runs` in `signal-engine-staging-postgres` (`signal_engine_staging`) returned `0` |
| **BullMQ Queue & Worker** | Active & polling every 30s | `signal-engine-staging-redis` has `bull:backtests:repeat` keys; `system_health` for `worker:backtests` showed `status: ok`, `lastCompletedAt: 2026-11-19T08:46:30.112Z` |
| **Worker Processing** | Operational | [main.ts](file:///home/deploy/Signal-engine/apps/worker/src/main.ts#L222-L227) runs `Worker("backtests", ...)` calling `processBacktests()` in [backtests.ts](file:///home/deploy/Signal-engine/apps/worker/src/backtests.ts#L121-L225) |
| **Research Service** | Operational | `signal-engine-staging-research` (`:8000`) receives `POST /backtests` and returns `metrics` + verified `assumptions` |
| **Repository Persistence** | Operational | `claimQueuedBacktests` + `finishBacktest` in [backtest-repository.ts](file:///home/deploy/Signal-engine/packages/database/src/backtest-repository.ts#L7-L82) persist results to `backtest_runs` |
| **Wrong DB / Discarded Jobs** | Not occurring | No failed or discarded jobs; `backtest_runs` was simply never populated prior to the verification run |

---

## 3. End-to-End Verification Experiment

A controlled verification experiment was submitted to staging via `POST /api/v1/backtests` (authenticated with `x-admin-api-key`) using existing `BTCUSDT` historical candles (`2,167` `1h` bars and `1,081` `4h` bars available in `market_candles`):

- **Backtest ID:** `6790ac1f-4b74-4f45-942f-fe6c4f158613`
- **Label in `assumptions`:** `"verification_experiment": "stage2-backtest-persistence-audit"`
- **Strategy:** `ema-trend-pullback` v1 (remains `enabled: false, approved: false`)
- **Instrument:** `BTCUSDT` (`2e064da2-bed7-4c25-b2b5-60aa7ccb47a2`)
- **Window:** `2026-09-01T00:00:00Z` to `2026-11-18T00:00:00Z` (`1h` entry / `4h` trend)
- **Explicit Costs:** `fee_bps_per_side: 5`, `spread_bps: 2`, `slippage_bps: 2`, `funding_bps_per_8h: 1`

### Observed Lifecycle Trace

1. **Request (`POST /api/v1/backtests`):** Returned `HTTP 201` at `2026-11-19T08:46:31.441Z` with `status: "queued"`.
2. **Claim (`worker:backtests`):** Next 30s BullMQ tick claimed the job at `startedAt: 2026-11-19T08:47:00.192Z` (`status: "running"`, `progress.stage: "running"`).
3. **Execution & Persistence (`finishBacktest`):** Completed at `completedAt: 2026-11-19T08:47:35.484Z` (~35.3s execution).
4. **API Retrieval (`GET /api/v1/backtests`):** Returned `total: 1` with `status: "completed"`:
   - `overall`: `83` trades, `win_rate: 0.3494`, `profit_factor: 0.6121`, `net_expectancy: -0.001929`, `max_drawdown: 0.1792`
   - `outOfSample`: `21` trades, `win_rate: 0.4286`, `profit_factor: 0.8686`, `net_expectancy: -0.000581`, `max_drawdown: 0.0399`
   - `legacyCostDataUnverified: false`

---

## 4. Conclusion

The backtest queuing, BullMQ worker consumption, Python research service execution, PostgreSQL persistence, and API retrieval pipeline are **fully functional** on staging. The empty `GET /api/v1/research/backtests` observation was caused by querying a non-existent `/research/backtests` path (instead of `/api/v1/backtests`) combined with `backtest_runs` having zero prior rows because Phase 8 candidate validations were posted directly to `/api/v1/research/validations`.
