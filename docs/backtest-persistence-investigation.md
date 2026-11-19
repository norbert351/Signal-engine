# Backtest Persistence Investigation (Stage 2)

**Date:** 2026-11-19  
**Environment:** Isolated Staging (`signal-engine-staging-*`, API on `127.0.0.1:4401`)  
**Verification Experiment Target:** Isolated test DB (`se-pg-test` / `signal_test`)

---

## 1. Executive Summary

Investigation of the reported empty response on `GET /api/v1/research/backtests` revealed **two distinct root causes**:

1. **Wrong endpoint path (`404 Not Found`):** `GET /api/v1/research/backtests` does **not** exist in `apps/api/src/research.controller.ts` (`@Controller("research")`) and returns HTTP `404` (`Cannot GET /api/v1/research/backtests`). The operational backtest endpoint is `GET /api/v1/backtests` (`apps/api/src/backtests.controller.ts`), while the research validation endpoint is `GET /api/v1/research/validations`.
2. **Zero operational backtests queued (`backtest_runs = 0`):** `GET /api/v1/backtests` returns HTTP `200` with `{"data":[],"total":0}` because **no operational backtest job has ever been submitted** to `POST /api/v1/backtests` in staging. Phase 8 candidate validations were executed via `scripts/run_phase8_research_validation.py` and posted directly to `POST /api/v1/research/validations` (`research_validation_runs` table, 3 rows), bypassing `backtest_runs` and BullMQ.

The BullMQ worker, Postgres persistence, and API query path are **all healthy and correctly wired**.

---

## 2. Diagnostic Evidence

### 2.1 Live Staging API Responses

- `GET http://127.0.0.1:4401/api/v1/research/backtests` -> **HTTP 404**:
  ```json
  {"message":"Cannot GET /api/v1/research/backtests","error":"Not Found","statusCode":404}
  ```
- `GET http://127.0.0.1:4401/api/v1/backtests` -> **HTTP 200**:
  ```json
  {"data":[],"total":0}
  ```
- `GET http://127.0.0.1:4401/api/v1/research/candidates` -> **HTTP 200** (`total: 3`).

### 2.2 Staging Postgres Row Counts (`signal-engine-staging-postgres` / `signal_engine_staging`)

| Table | Row Count | Notes |
|-------|-----------|-------|
| `backtest_runs` | `0` | No operational backtests queued or completed |
| `event_backtest_runs` | `0` | No event backtests run |
| `research_hypotheses` | `3` | `CTB-SR-PIN-ENGULF`, `EMP-DAY-1`, `WADE-SWEEP-BMS` |
| `research_validation_runs` | `3` | Phase 8 validation outputs |
| `research_promotion_decisions` | `3` | Phase 8 automated promotion gate decisions |
| `strategy_configs` | `6` | All disabled and unapproved |
| `instruments` | `36` | `TONUSDT` disabled/unavailable |
| `market_candles` | `42,237` | `BNBUSDT`, `BTCUSDT`, `ETHUSDT`, `SOLUSDT` across `1m`/`5m`/`15m`/`1h`/`4h`/`1d` |

### 2.3 Environment & Database Wiring

Both `signal-engine-staging-api` and `signal-engine-staging-worker-backtests` point to the exact same Postgres instance and database:

- `signal-engine-staging-api`: `DATABASE_URL=postgresql://***@postgres:5432/signal_engine_staging`
- `signal-engine-staging-worker-backtests`: `DATABASE_URL=postgresql://***@postgres:5432/signal_engine_staging`, `RESEARCH_SERVICE_URL=http://research:8000`, `REDIS_URL=redis://redis:6379`
- `signal-engine-staging-research`: healthy on `http://172.23.0.10:8000/health` (`{"status":"ok","service":"signal-engine-research"}`).

### 2.4 BullMQ Queue & Worker Inspection (`signal-engine-staging-redis`)

- `ZCARD bull:backtests:completed` = `100` (capped by `removeOnComplete: 100`)
- `ZCARD bull:backtests:failed` = `0`
- Latest repeatable job (`repeat:2f5d67410c02433bd51c7c2324f192e0:1795075440000`, `repeat.count: 110`, `every: 30000`):
  - `returnvalue`: `{"claimed":0,"completed":0,"failed":0,"stale":0}`
- Worker logs (`signal-engine-staging-worker-backtests`):
  `Signal Engine workers started for role(s): backtests. Strategy configs remain disabled by default.`

**Conclusion:** The BullMQ `backtests` worker is actively polling every 30 seconds, claiming `0` queued rows from `backtest_runs`, and completing cleanly without errors. Nothing is being discarded or written to a different database.

---

## 3. Controlled End-to-End Verification Experiment (Isolated)

To trace a complete backtest from request -> execution -> persistence -> retrieval **without** modifying `signal_engine_staging` data, an isolated verification experiment was executed against `se-pg-test` (`postgres://test:test@127.0.0.1:15532/signal_test`) using 3,248 real historical `BTCUSDT` (`1h` + `4h`) candles exported read-only from staging:

1. **Seed historical candles:** Inserted `2,167` `1h` bars (`2026-08-21T01:00:00Z` to `2026-11-19T07:00:00Z`) and `1,081` `4h` bars (`2026-05-23T04:00:00Z` to `2026-11-19T04:00:00Z`) into `se-pg-test.market_candles`.
2. **Request (`createBacktest` — same repository call as `POST /api/v1/backtests`):**
   - `strategyKey`: `"ema-trend-pullback"`, `strategyVersion`: `1`, `timeframe`: `"1h"`, `trendTimeframe`: `"4h"`
   - `assumptions`: `{"fee_bps_per_side": 5, "spread_bps": 2, "slippage_bps": 3, "funding_bps_per_8h": 1}`
   - Created row `id: b8600b4a-040a-4bac-84e6-967e1bc094ee` with `status: "queued"`.
3. **Worker Execution (`processBacktests()` -> `POST http://172.23.0.10:8000/backtests`):**
   - Result: `{ claimed: 1, completed: 1, failed: 0, stale: 0 }`
   - Claimed at `2026-11-19T08:06:55.667Z`, completed at `2026-11-19T08:07:28.833Z`.
4. **Persistence & Retrieval (`listBacktests()` — same repository call as `GET /api/v1/backtests`):**
   - `status`: `"completed"`
   - `legacyCostDataUnverified`: `false`
   - `assumptions`: `{"version": "costs-v1", "explicit": true, "datasetVersion": "a2775491de0360c5", "dataQualityStatus": "VALID", "fee_bps_per_side": 5, "spread_bps": 2, "slippage_bps": 3, "funding_bps_per_8h": 1, "market": "crypto_perpetual"}`
   - `overall`: `97` trades, `win_rate: 0.3505`, `profit_factor: 0.5765`, `net_expectancy: -0.002334`, `max_drawdown: 0.2318`
   - `outOfSample`: `25` trades, `win_rate: 0.4400`, `profit_factor: 0.8116`, `net_expectancy: -0.000889`, `max_drawdown: 0.0436`

---

## 4. Checklist Answers

| Question | Answer |
|----------|--------|
| Have backtests been executed? | Research validations (`3`) ran via Python script into `research_validation_runs`. Operational backtests (`backtest_runs`) have never been queued (`0`). |
| Are backtest jobs registered and processed? | Yes (`repeat-backtests` every 30s, `count=110`, `0` failed). |
| Are BullMQ workers consuming jobs? | Yes (`signal-engine-staging-worker-backtests` returns `{claimed:0, completed:0, failed:0, stale:0}`). |
| Does the backtesting service persist results? | Yes, verified end-to-end via `processBacktests()` -> `finishBacktest()`. |
| Are database repositories correctly connected? | Yes, API and worker share `postgres:5432/signal_engine_staging`. |
| Does the API query use the right tables/filters? | `GET /api/v1/backtests` queries `backtest_runs` correctly; `GET /api/v1/research/backtests` does not exist (404). |
| Are records written to a different DB/env? | No. |
| Are completed jobs discarded/not recorded? | No. |
