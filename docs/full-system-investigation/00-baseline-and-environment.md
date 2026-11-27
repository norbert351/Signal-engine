# 00 — Baseline and Environment

**Date (UTC):** `2026-11-27T23:08Z`  
**Repository:** `https://github.com/norbert351/Signal-engine`  
**Working Directory:** `/home/deploy/Signal-engine`  
**Branch:** `ops/final-deployment-signoff`  
**HEAD Commit:** `3966ba6` (`feat(platform): complete market health service, paper ambiguity resolution, news feed polling, AI market research, and dashboard UI upgrades`)

---

## 1. Git & Working Tree State

- **Active branch:** `ops/final-deployment-signoff` (not `main`; no direct commits to `main`).
- **Untracked file preserved:** `docs/forward-validation-and-shadow-qualification/11-comprehensive-operational-verification.md`
- **Recent commits:**
  - `3966ba6` — Market health service, paper ambiguity resolution, news feed polling, AI market research, dashboard UI upgrades
  - `79e7848` — Stage 2 continuation reports
  - `ecc881b` — AI caching/dedupe, opt-in intelligence worker, 5-state provider status
  - `1ac4f87` — Continuation audit & gap register
  - `9fc77ae` — Signal AI audit runs & forex price precision
  - `36dc945` — 12-part final production deployment sign-off reports
  - `0b3c06f` — EXP-08 resource preflight tests & owner-gated activation helper
  - `c06da48` — Playwright dashboard acceptance suite

---

## 2. Host & Runtime Environment

- **OS:** Linux (4 vCPU cores)
- **Host Node.js:** `v22.23.2` (Note: `package.json` specifies `>=24.0.0 <25.0.0`; Dockerfiles and CI use Node 24; host pnpm emits `Unsupported engine` warning)
- **Package Manager:** `pnpm@10.20.0` (`turbo@2.11.10`)
- **Python Research Venv:** `services/research/.venv` (Python 3.12, pytest 9.2.0)
- **Host Resource Snapshot (`free -h`, `df -h`, `uptime`):**
  - **RAM:** `7.8 GiB` total, `5.0 GiB` used, `1.6 GiB` free, `2.7 GiB` available
  - **Swap:** `4.0 GiB` total, `4.0 GiB` used, **`17 MiB` free** (critical swap pressure)
  - **Load Average:** `6.43, 6.51, 5.68` (4 cores -> `host:cpu` in `system_health` is `error` with `load1=7.57`, `loadPct=189.25%`)
  - **Disk (`/`):** `96 GiB` total, `76 GiB` used, `21 GiB` available (`79%`)

---

## 3. Running Containers & Services

### Signal Engine Production (`signal-engine-*`, untouched)
- `signal-engine-api-1`: Up 12 days (healthy), `127.0.0.1:4400->4400/tcp`
- `signal-engine-worker-{ingestion,monitor,scanner,paper,notifications,backtests}-1`: Up 12 days to 2 weeks
- `signal-engine-research-1`: Up 12 days (healthy)
- `signal-engine-postgres-1` (`postgres:17-alpine`), `signal-engine-redis-1` (`redis:7-alpine`): Up 2 weeks (healthy)
- `GET http://127.0.0.1:4400/api/v1/health`: `{"status":"ok","database":"ok","tradingExecution":false}`

### Signal Engine Staging (`signal-engine-staging-*`, untouched)
- `signal-engine-staging-api`: Up 8 days (healthy), `127.0.0.1:4401->4400/tcp`
- `signal-engine-staging-worker-{ingestion,monitor,scanner,paper,notifications,backtests}`: Up 8 days (healthy)
- `signal-engine-staging-research`: Up 8 days (healthy)
- `signal-engine-staging-postgres` (`postgres:17-alpine`), `signal-engine-staging-redis` (`redis:7-alpine`): Up 10 days (healthy)
- `GET http://127.0.0.1:4401/api/v1/health`: `{"status":"ok","database":"ok","tradingExecution":false}`
- **Important Discrepancy:** Staging containers were built/started ~8–10 days ago (Nov 19), so they are running an **older build** that predates `3966ba6`, `ecc881b`, `9fc77ae`, and `c06da48`.

### Isolated Test DB & Unrelated Host Services
- `se-pg-test` (`postgres:16-alpine`): Up 2 weeks, `0.0.0.0:15532->5432/tcp` (used for `TEST_DATABASE_URL`)
- Unrelated Supabase (`supabase_*`) and Alveron (`alveron-*`) containers present on host; untouched.

---

## 4. Database Baseline (`signal-engine-staging-postgres`)

- **Tables:** 95 relations in `public` schema.
- **Migrations:** `schema_migrations` has 19 rows (including `0012_open_source_news_verification.sql`, `0013_news_market_impact.sql`, `0014_shadow_evaluations.sql`, `0015_trading_intelligence_platform.sql` from earlier branch lineage), while `packages/database/drizzle/` contains `0001_initial.sql` through `0020_isolated_forward_shadow.sql` (20 files).
- **Instruments (36 rows):** 19 enabled `binance_usdm` crypto symbols, `TONUSDT` disabled (`enabled=f, available=f`), 5 enabled `twelve_data` forex/metals (`EUR_USD`, `GBP_USD`, `USD_JPY`, `EUR_JPY`, `XAU_USD`), 11 disabled `oanda_v20` rows.
- **Candles (`market_candles`):** `1m` (62,573), `5m` (13,472), `15m` (37,433), `1h` (31,981), `4h` (19,513), `1d` (5,804).
- **Strategies:** `strategy_configs` (6 rows, all `enabled=f, approved=f`), `event_strategy_configs` (3 rows, all `enabled=f, approved=f`).
- **Knowledge Base:** 7 sources, 614 chunks, 7 rules, 4 conflicts.
- **News & AI:** 568 `news_articles`, 197 `ai_model_runs`.
- **System Health Discrepancies:**
  - `candles` status is `degraded`: `{"symbols": 19, "staleSymbols": 15, "forexMarketClosed": true}`. Only `BTCUSDT`, `ETHUSDT`, `BNBUSDT`, `SOLUSDT` are actively refreshed in staging; the other 15 crypto symbols have `verified_at` from `2026-11-20` and `stale_candles` errors.
  - `signal-engine-staging-worker-ingestion` logs repeated `TWELVE_DATA_API_KEY missing; forex ingestion skipped`.
  - `host:cpu` status is `error` (`load1=7.57`, `loadPct=189.25`).

---

## 5. Forward Experiments Baseline (Preserved)

| Experiment | Hash | State | Last Ingestion | Last Evaluation | Signals (Accepted / Rejected) | Outcomes | Cron Status |
|---|---|---|---|---|---|---|---|
| `EXP-08-FORWARD-SHADOW-V1` | `b62f70677f206c08` | `RUNNING` | `2026-11-27 22:02:10Z` | `2026-11-27 22:02:15Z` | 2 Accepted / 13 Rejected | 2 `PENDING_OUTCOME` | **Skipped at `23:02:01Z`** (`free_swap_mb=17 < 128`) |
| `EXP-09-HTF-A2-BFG-SHADOW-V1` | `f97254aabcaeb0b8` | `RUNNING` | `2026-11-27 23:02:15Z` | `2026-11-27 23:02:26Z` | 11 Accepted / 95 Rejected | 3 `PENDING_OUTCOME`, 8 `STOP_LOSS_HIT` | Running every 4h (`avail_mem_mb >= 512`) |

---

## 6. Baseline Test Suite Verification

- `pnpm typecheck`: **8/8 tasks passed** (cached)
- `TEST_DATABASE_URL="postgresql://test:test@127.0.0.1:15532/signal_test" pnpm test -- --run`: **8/8 tasks passed** (cached; `worker` 43/43, `api` 37/37, `database` 14/14, `core`, `market-data`)
- `services/research/.venv/bin/pytest services/research/tests -q`: **69/69 passed** (22.96s)
- TS/Python Parity (`tests/parity/compare.mjs`): **6/6 strategies `PARITY_OK`**, 96 fixtures, 0 material differences
- **Not run against live staging:** Playwright browser acceptance (`tests/browser/dashboard.spec.mjs`) was not run against a live updated container because staging containers are frozen on an older build.

---

## 7. Key Discrepancies Between Previous Reports and Reality

1. **Staging runtime vs Git HEAD:** Previous reports (`docs/platform-completion/10-final-completion-report.md`) describe features from `3966ba6` as complete, but running staging containers are 8–10 days old and do not run `3966ba6`.
2. **Staging market data coverage:** `candles` in staging `system_health` reports **15/19 crypto symbols stale**, because staging ingestion only polls 4 symbols (`BTCUSDT`, `ETHUSDT`, `BNBUSDT`, `SOLUSDT`).
3. **`TONUSDT` in `docker-compose.yml`:** Still present in `CRYPTO_SYMBOLS` defaults (`docker-compose.yml:161,174`) despite being disabled in worker code.
4. **EXP-08 stalled by host swap exhaustion:** `free_swap_mb=17` caused `run_forward_shadow_cron.sh` to skip at `23:02:01Z`.
5. **Runtime & integration defects found in code:** `latest` vs `latestCloseTime` mismatch in `DashboardController.liveMarkets()` and `dashboard.ui.ts`, `sourceKey` mismatch in `news-feeds.ts` vs `news-intelligence.ts`, `paper-tracker.ts` expiry/gap/LTF-TP1-then-SL bugs, `backup-restore-drill.sh` stale migration count (11 vs 20), and `promotion-gate.ts` vs `qualification-engine.ts` gate divergence.
