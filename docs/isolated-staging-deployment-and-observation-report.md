# Signal Engine: Isolated Staging Deployment and Observation Report

**Date:** 2026-11-17  
**Feature Branch:** `feat/ai-news-event-intelligence` (`origin/feat/ai-news-event-intelligence`)  
**Deployed Commit:** `6391c5e` (*Docs: staging readiness and live data validation report*)  
**Staging Worktree:** `/home/deploy/Signal-engine-staging`  
**Production Workspace (Untouched):** `/home/deploy/Signal-engine` (`build/full-market-scanner` at `78620ff`)  
**Overall Deployment Status:** **PARTIAL** (Isolated staging deployed and functionally verified; Telegram delivery **BLOCKED** pending private test destination; 24-hour observation **PARTIAL** at ~21 minutes elapsed)

---

## 1. Deployed Commit & Git Verification

- **Feature Branch Verified:** `origin/feat/ai-news-event-intelligence` at commit `6391c5e` (`6391c5e Docs: staging readiness and live data validation report`), checked out as a detached git worktree at `/home/deploy/Signal-engine-staging`.
- **Production Tree Preserved:** `/home/deploy/Signal-engine` remained untouched on `build/full-market-scanner` (`78620ff`), with zero branch switches, zero merges into `main`, and zero modifications to production containers or volumes.

---

## 2. Resource Assessment

| Resource | Pre-Deployment | Post-Deployment | Assessment |
|---|---|---|---|
| **Disk (`/dev/sda1`, 96G)** | 57G used, 40G free (60%) | 59G used, 38G free (61%) | **COMPLETE** — Sufficient headroom |
| **Memory (7.8 GiB RAM)** | 3.9 GiB available | 3.5 GiB available | **COMPLETE** — Staging stack uses ~335 MiB RSS total |
| **Swap (4.0 GiB)** | 3.2 GiB used, 798 MiB free | 3.2 GiB used, 791 MiB free | **PARTIAL** — Host swap already high prior to staging |
| **CPU (4 cores)** | Load avg `2.78, 2.15, 2.00` | Staging containers idle <1% CPU (Redis 11.6% burst) | **COMPLETE** — Sufficient capacity |

---

## 3. Isolation Architecture

Staging was deployed via a dedicated Compose project (`signal-engine-staging`) using `/home/deploy/Signal-engine-staging/docker-compose.staging.yml` and `/home/deploy/Signal-engine-staging/.env.staging` (`chmod 600`):

- **Separate Compose Project & Images:** `signal-engine-staging-api:local`, `signal-engine-staging-worker:local`, `signal-engine-staging-research:local` (production `:local` images untouched).
- **Separate Network:** `signal-engine-staging_default` (bridge).
- **Separate Persistent Volumes:** `signal-engine-staging_postgres_data`, `signal-engine-staging_redis_data` (production `signal-engine_postgres_data` and `signal-engine_redis_data` untouched).
- **Separate API Port:** `127.0.0.1:4401->4400/tcp` (localhost-only; production remains on `127.0.0.1:4400->4400/tcp`).
- **Separate Credentials:** Fresh `openssl rand -hex 24` values generated for `POSTGRES_PASSWORD` and `ADMIN_API_KEY`; `POSTGRES_USER=signal_staging`, `POSTGRES_DB=signal_engine_staging`.
- **Paid API Credit Protection:** `TWELVE_DATA_API_KEY` left empty in staging so forex polling is skipped without consuming production's Twelve Data credit budget.
- **Telegram Isolation:** `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, and `TELEGRAM_CHAT_IDS` set to empty strings in staging.

---

## 4. Container Inventory

### Staging Containers (`signal-engine-staging`)

| Container | Image | Status | Host Ports | Restarts | Memory Usage |
|---|---|---|---|---|---|
| `signal-engine-staging-api` | `signal-engine-staging-api:local` | Up 21 minutes (healthy) | `127.0.0.1:4401->4400/tcp` | 0 | 41.82 MiB / 256 MiB |
| `signal-engine-staging-postgres` | `postgres:17-alpine` | Up 21 minutes (healthy) | None (internal `5432/tcp`) | 0 | 60.76 MiB / 384 MiB |
| `signal-engine-staging-redis` | `redis:7-alpine` | Up 21 minutes (healthy) | None (internal `6379/tcp`) | 0 | 10.00 MiB / 384 MiB |
| `signal-engine-staging-research` | `signal-engine-staging-research:local` | Up 21 minutes (healthy) | None (internal `8000/tcp`) | 0 | 38.90 MiB / 512 MiB |
| `signal-engine-staging-migrate` | `signal-engine-staging-worker:local` | Exited (0) | None | 0 | — |
| `signal-engine-staging-worker-ingestion` | `signal-engine-staging-worker:local` | Up 9 minutes (healthy) | None | 0 | 39.27 MiB / 256 MiB |
| `signal-engine-staging-worker-scanner` | `signal-engine-staging-worker:local` | Up 9 minutes (healthy) | None | 0 | 26.93 MiB / 256 MiB |
| `signal-engine-staging-worker-paper` | `signal-engine-staging-worker:local` | Up 9 minutes (healthy) | None | 0 | 26.64 MiB / 192 MiB |
| `signal-engine-staging-worker-notifications` | `signal-engine-staging-worker:local` | Up 9 minutes (healthy) | None | 0 | 26.35 MiB / 128 MiB |
| `signal-engine-staging-worker-backtests` | `signal-engine-staging-worker:local` | Up 9 minutes (healthy) | None | 0 | 27.14 MiB / 256 MiB |
| `signal-engine-staging-worker-monitor` | `signal-engine-staging-worker:local` | Up 9 minutes (healthy) | None | 0 | 37.27 MiB / 128 MiB |

*Note:* Initial worker healthchecks timed out at 8s (manual run measured `12.882s` under container CPU cap); staging Compose worker healthcheck timeout was adjusted to `20s` (interval `45s`), after which all 6 workers reached `(healthy)`.

### Production Containers (Verified Unchanged)

`signal-engine-api-1` (Up 2 days, healthy, `127.0.0.1:4400`), `signal-engine-research-1` (Up 2 days, healthy), `signal-engine-worker-backtests-1` (Up 2 days), `signal-engine-worker-ingestion-1`, `signal-engine-worker-monitor-1`, `signal-engine-worker-scanner-1`, `signal-engine-worker-paper-1`, `signal-engine-worker-notifications-1` (all Up 5 days), `signal-engine-postgres-1` (Up 6 days, healthy), `signal-engine-redis-1` (Up 6 days, healthy).

---

## 5. Database and Redis Isolation

- **Database:** `signal_engine_staging` owned by `signal_staging` inside `signal-engine-staging-postgres`. All 11 migrations (`0001_initial.sql` through `0011_ai_news_event_intelligence.sql`) applied cleanly. Active connections observed: `8`.
- **Redis:** Isolated `signal-engine-staging-redis` instance (`3.10M` used / `256.00M` maxmemory, `db0:keys=216`, `noeviction`, AOF enabled).

---

## 6. API and Worker Health

- `GET http://127.0.0.1:4401/api/v1/health`: **200 OK** (`"status":"ok"`, `"database":"ok"`, `"databaseLatencyMs":1`, `"tradingExecution":false`, curl latency `6.69 ms`).
- `GET http://127.0.0.1:4401/api/v1/system/health`: All 6 worker heartbeats (`worker:backtests`, `worker:ingestion`, `worker:monitor`, `worker:notifications`, `worker:paper`, `worker:scanner`) reporting `"status":"ok"`, `activeJobs: 0`, `consecutiveFailures: 0`, `stalled: false`, `redisReady: true`.
- Overall `/api/v1/system/health` reports `degraded` solely because staging intentionally restricts `CRYPTO_SYMBOLS` to 4 symbols (`BTCUSDT,ETHUSDT,BNBUSDT,SOLUSDT`) and skips forex (`TWELVE_DATA_API_KEY` empty), leaving unpolled symbols in `missing_historical_data`.

---

## 7. Functional Test Results

| Check | Status | Evidence |
|---|---|---|
| **API & Worker Health** | **COMPLETE** | `/api/v1/health` 200 OK (6.69 ms); all 10 staging containers `(healthy)` |
| **Database & Redis Connection** | **COMPLETE** | 11 migrations applied; Redis `PING` / `INFO` / BullMQ operational |
| **News Ingestion (5 Public Feeds)** | **COMPLETE** | All 5 feeds returned HTTP 200 (`federal_reserve_rss` 2831 ms, `ecb_press_rss` 297 ms, `sec_press_rss` 372 ms, `coindesk_rss` 920 ms, `cointelegraph_rss` 203 ms); 4 articles persisted in `news_articles` |
| **AI Deterministic Fallback** | **COMPLETE** | `deterministic_fallback` active (`healthStatus: ok`); `openai`, `gemini`, `anthropic` in `awaiting_credentials`; 1 Layer-2 `ai_model_runs` record persisted |
| **Event Ingestion & Processing** | **COMPLETE** | Controlled `US CPI YoY (Staging Fixture)` (`actualValue: 0.0`, `consensusValue: 0.2`) persisted in `economic_events` (`status: monitoring_reaction`) |
| **Dashboard Data Loading** | **COMPLETE** | `/api/v1/dashboard` and `/api/v1/docs` returned HTTP 200; all 7 tabs (`overview`, `news`, `calendar`, `event-trading`, `technical`, `reports`, `performance`) present; `/api/v1/intelligence` & `/api/v1/event-signals` returned persisted records |
| **Signal Rejection & Expiry** | **COMPLETE** | `evaluateEventTradingForEvent` evaluated all 3 event strategies on `BTCUSDT`; all 3 returned `validationStatus: "rejected"`, `outcomeStatus: "rejected"`, `actionClassification: "NO_TRADE"`, `riskClassification: "BLOCKED"` |
| **Queue Recovery** | **COMPLETE** | BullMQ `staging-recovery-check` queue accepted job `1`, verified `waiting: 1`, `failed: 0`, and obliterated cleanly |
| **Secret Redaction** | **COMPLETE** | `SECRET_REDACTION_LEAKS=0` across `/api/v1/system/health` and logs of `api`, `worker-ingestion`, `worker-notifications`, and `worker-scanner` |

---

## 8. Telegram Status

- **Status:** **BLOCKED**
- **Details:** No private staging Telegram chat ID or authorization was provided. `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, and `TELEGRAM_CHAT_IDS` remain empty in staging. `notification_deliveries` count in `signal_engine_staging` is `0`. Production Telegram destinations were never touched.
- **Requirement to Unblock:** Provide a dedicated private test bot token and private test chat ID for staging `.env.staging`, then run a single guarded delivery test.

---

## 9. Strategy State

Verified via `GET http://127.0.0.1:4401/api/v1/strategies` and `GET http://127.0.0.1:4401/api/v1/event-strategies`:

- **Technical Strategies (6/6):** `ema-trend-pullback`, `market-structure-continuation`, `range-breakout-retest`, `support-resistance-rejection`, `trend-reversal-momentum`, `volatility-expansion-breakout` — all `enabled: false`, `approved: false`.
- **Event Strategies (3/3):** `post-event-momentum`, `post-event-reversal`, `pre-event-positioning` — all `enabled: false`, `approved: false`.
- **Execution:** `tradingExecution: false`, 0 trades executed, 0 orders placed.

---

## 10. Security Review

- **Staging Endpoints & Ports:**
  - `signal-engine-staging-api` is bound strictly to `127.0.0.1:4401->4400/tcp` (not publicly exposed).
  - `signal-engine-staging-postgres` (`5432/tcp`) and `signal-engine-staging-redis` (`6379/tcp`) have **no host port bindings** (`expose` only on isolated `signal-engine-staging_default` bridge).
- **Existing `se-pg-test` Exposure (Port 15532):**
  - **Finding:** Container `se-pg-test` (`postgres:16-alpine`, Up 6 days) is bound to `0.0.0.0:15532->5432/tcp` and `[::]:15532->5432/tcp` on the default `bridge` network (`172.17.0.2`), exposing a PostgreSQL port on all host interfaces.
  - **Action Taken:** Left untouched per authorization restrictions (not removed, firewall rules not altered). Recommend restricting `se-pg-test` to `127.0.0.1:15532:5432` or removing it when no longer needed for testing.

---

## 11. Rollback Procedure (Staging-Only)

Tested staging-only backup created at `/home/deploy/Signal-engine-staging/backups/staging_pre_observation.sql.gz` (`389K`, non-empty).

To roll back staging without affecting production:

```bash
cd /home/deploy/Signal-engine-staging

# 1. Stop staging API and workers (keep postgres running for restore, or down -v for full teardown)
docker compose --env-file .env.staging -f docker-compose.staging.yml stop api worker-ingestion worker-scanner worker-paper worker-notifications worker-backtests worker-monitor

# 2. Restore staging DB from staging-only backup
gunzip -c backups/staging_pre_observation.sql.gz | docker exec -i signal-engine-staging-postgres sh -c 'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"'

# 3. Complete teardown (staging containers, staging network, staging volumes only)
docker compose --env-file .env.staging -f docker-compose.staging.yml down -v
```

---

## 12. Twenty-Four-Hour Observation

- **Status:** **PARTIAL**
- **Actual Elapsed Observation Time:** ~21 minutes (initial deployment baseline: 2026-11-17T08:20+01:00 to 2026-11-17T08:42+01:00).
- **Observed Baseline Metrics:**
  - API uptime: 21 min, latency `6.69 ms`, 0 restarts.
  - Worker heartbeats: all 6 workers `ok`, 0 restarts, 0 failed jobs.
  - Database: healthy, 8 connections, 1 ms query latency.
  - Redis: healthy, `3.10M / 256.00M` memory, `216` keys.
  - News providers: 5/5 public RSS feeds HTTP 200.
  - Host disk: `38G` free (`61%`); host RAM: `3.5 GiB` available.
- **Remaining:** Full 24-hour continuous observation cannot be claimed until 24 hours have elapsed (2026-11-18T08:20+01:00).

---

## 13. Outstanding Issues

1. **24-Hour Observation Pending (PARTIAL):** Only ~21 minutes of runtime have elapsed since staging deployment; 24-hour continuous observation remains to be completed.
2. **Telegram Delivery Unconfigured (BLOCKED):** Private test destination ID and authorization are required to test Telegram notifications in staging.
3. **Worker Healthcheck Timeout Tuning:** Upstream `docker-compose.yml` uses `timeout: 8s` for `node apps/worker/dist/healthcheck.js`, which exceeded 8s (`12.88s` observed) under container CPU limits; `docker-compose.staging.yml` uses `timeout: 20s`.
4. **Host `se-pg-test` Port 15532 Exposure:** Pre-existing container `se-pg-test` remains bound to `0.0.0.0:15532` and `[::]:15532`; requires separate authorization to restrict or remove.
