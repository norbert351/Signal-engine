# 00 — Current-State Audit

**Date (UTC):** `2026-11-22T03:15Z`  
**Repository:** `/home/deploy/Signal-engine`  
**Branch:** `ops/final-deployment-signoff`  
**HEAD:** `36dc945` (`docs(ops): add 12-part final production deployment sign-off reports`)

---

## 1. Git & Working Tree State (Verified)

- **Current branch:** `ops/final-deployment-signoff`
- **HEAD commit:** `36dc945`
- **Expected handoff commits present:**
  - `36dc945`: `docs(ops): add 12-part final production deployment sign-off reports`
  - `0b3c06f`: `ops(exp08): expand resource preflight tests and add owner-gated activation helper`
  - `c06da48`: `test(browser): add Playwright dashboard acceptance suite and fix responsive/auth UI`
  - `0d234ec`: `chore(runtime): standardize repository, Dockerfiles, and CI on Node.js 24`
- **Remote metadata (`git ls-remote origin`):** `refs/heads/main` is at `7110b5bbd17cc26e0ef4ee52c1bee9c03ca14dc4` (fetched metadata only; no merge or rebase performed).
- **Uncommitted changes:**
  - Untracked: `docs/forward-validation-and-shadow-qualification/11-comprehensive-operational-verification.md` (preserved untouched).

---

## 2. Host, Runtime & Resource State (Verified)

- **OS:** Linux `6.8.0-147-generic` (`x86_64`), `4` CPUs.
- **Memory:** `7.8 GiB` total (`4.6 GiB` used, `377 MiB` free, `3.2 GiB` available).
- **Swap:** `4.0 GiB` total (`4.0 GiB` used, `3.7 MiB` free).
- **Disk (`/`):** `96G` total (`77G` used, `20G` available, `80%` used).
- **Runtime versions:**
  - Host CLI: `node v22.23.2`, `npm 10.9.8`, `python3 3.12.3` (triggers pnpm `Unsupported engine` warning against `package.json` `engines.node >=24.0.0 <25.0.0`).
  - Staging API (`signal-engine-staging-api`): `node v24.22.3`.
  - Staging Ingestion Worker (`signal-engine-staging-worker-ingestion`): `node v24.22.3`.
  - Production API (`signal-engine-api-1`): `node v22.23.5` (not deployed, per restriction).

---

## 3. Docker Containers & Runtime Separation (Verified)

- **Staging stack (`signal-engine-staging-*`):**
  - 10 running containers (`api`, `research`, `postgres`, `redis`, `worker-ingestion`, `worker-scanner`, `worker-paper`, `worker-notifications`, `worker-backtests`, `worker-monitor`), all `healthy`, plus `signal-engine-staging-migrate` (`Exited (0)`).
  - Staging API bound to `127.0.0.1:4401->4400/tcp`.
  - `GET http://127.0.0.1:4401/api/v1/health` -> `200` (`database: "ok"`, `tradingExecution: false`).
- **Production stack (`signal-engine-*`):**
  - 10 running containers + `signal-engine-migrate-1` (`Exited (0)`), untouched.
  - Production API bound to `127.0.0.1:4400->4400/tcp`.
  - `GET http://127.0.0.1:4400/api/v1/health` -> `200` (`database: "ok"`, `tradingExecution: false`).
- **Isolated test database (`se-pg-test`):**
  - `postgres:16-alpine` running, bound to `0.0.0.0:15532->5432/tcp` (untouched).
- **Candidate images present:** `signal-engine-api:candidate-signoff` (`617MB`), `signal-engine-worker:candidate-signoff` (`616MB`), `signal-engine-api:candidate-qual` (`612MB`).

---

## 4. Safety Invariants & Strategy Registry (Verified)

- **`tradingExecution`:** `false` (verified on both staging `:4401` and prod `:4400`).
- **Strategy configs (`strategy_configs`):**
  - Staging DB: `0/6` enabled, `0/6` approved.
  - Production DB: `0/6` enabled, `0/6` approved.
- **`TONUSDT`:** `enabled=f`, `available=f` in staging `instruments` table.

---

## 5. EXP-08 & EXP-09 Forward Shadow Experiments (Verified)

- **Cron schedules (`crontab -l`):**
  - `2 * * * * /home/deploy/Signal-engine/scripts/run_forward_shadow_cron.sh >> /tmp/exp08-forward-shadow.log 2>&1`
  - `2 */4 * * * /home/deploy/Signal-engine/scripts/run_exp09_forward_shadow_cron.sh >> /tmp/exp09-forward-shadow.log 2>&1`
- **Wrapper script SHA-256 hashes (unmodified):**
  - `scripts/run_forward_shadow_cron.sh`: `9ccd9a3c00a14a6de70d082ef53a2e3967605cd1a3e7bcfe087cc2098337d4a5`
  - `scripts/run_exp09_forward_shadow_cron.sh`: `22aff8ec1e668bb0dd1057ee7d61c0f8bf74321981516a04b4e8910a7f277385`
- **Staging DB (`research_forward_experiments`):**
  - `EXP-08-FORWARD-SHADOW-V1`: `state=RUNNING`, `configuration_hash=b62f70677f206c08`, `started_at=2026-11-21 08:09:40.278+00`, `last_evaluation_at=2026-11-21 20:02:11.274+00`.
  - `EXP-09-HTF-A2-BFG-SHADOW-V1`: `state=RUNNING`, `configuration_hash=f97254aabcaeb0b8`, `started_at=2026-11-21 21:18:53.815+00`, `last_evaluation_at=2026-11-22 03:02:17.288+00`.
  - `research_forward_signals`: `0` rows.
- **Differences from handoff / operational finding:**
  - `EXP-08` has been **skipped for 7 consecutive hourly cycles** (`2026-11-21T21:02:01Z` through `2026-11-22T03:02:01Z`) with `SKIP resource_pressure free_swap_mb=...` (`109, 12, 40, 43, 51, 54, 3`) because `exp08-preflight.patch` remains **INACTIVE** pending explicit owner authorization (`OWNER_AUTHORIZED=yes bash scripts/activate-exp08-preflight.sh`).

---

## 6. Market Data, AI, News & Knowledge State (Verified)

- **Market candles (staging DB):**
  - `crypto_perpetual` (`binance_usdm`): `127,520` candles across `20` instruments.
  - `forex` (`twelve_data`): `0` candles across `5` instruments (`oanda_v20`: `0` candles across `11` instruments).
  - **Root cause for 0 Forex candles:** Although `.env` on the host has `TWELVE_DATA_API_KEY` (length 32) and `FOREX_SYMBOLS=EUR_USD,GBP_USD,USD_JPY,EUR_JPY,XAU_USD`, the running `signal-engine-staging-worker-ingestion` container has `TWELVE_DATA_API_KEY=""` (empty) and `FOREX_SYMBOLS=EUR_USD,GBP_USD`.
- **AI provider configuration:**
  - `.env` and `signal-engine-staging-api` have `DEEPSEEK_API_KEY` set (length 35) and `AI_PROVIDER=deepseek`.
  - `ai_providers` DB table has `5` seeded rows (`deterministic_fallback`, `openai`, `anthropic`, `gemini`, `deepseek`), with `deepseek` still showing `health_status='awaiting_credentials'` in DB.
- **News & knowledge (staging DB):**
  - `news_articles`: `568` rows.
  - `trading_knowledge_sources`: `7` rows; `trading_knowledge_chunks`: `614` rows (128-dim `double precision[]`).

---

## 7. Baseline Automated Test Verification (Verified)

- `pnpm build`: `5/5` packages succeeded.
- `pnpm typecheck`: `5/5` packages succeeded.
- `TEST_DATABASE_URL=postgresql://test:test@127.0.0.1:15532/signal_test pnpm test`: `8/8` workspace tasks passed (4 live Twelve Data tests in `@signal-engine/market-data` skipped for credit preservation).
- Python research (`services/research` via `signal-engine-staging-research:local` `pytest -q`): `68 passed, 1 skipped` in `19.03s`.
