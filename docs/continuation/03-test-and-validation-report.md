# 03 — Test and Validation Report

**Date (UTC):** `2026-11-22T03:21Z`  
**Branch:** `ops/final-deployment-signoff`

---

## 1. Automated Build, Typecheck & Test Results (Post-Final-Edit)

| Suite | Command | Passed | Failed | Skipped | Notes |
|---|---|---|---|---|---|
| Workspace Build | `pnpm build` | 5/5 packages | 0 | 0 | Clean |
| Workspace Typecheck | `pnpm typecheck` | 5/5 packages | 0 | 0 | Clean |
| `@signal-engine/core` | `pnpm test --force` | 126 | 0 | 0 | 24 test files |
| `@signal-engine/market-data` | `pnpm test --force` | 44 | 0 | 4 | `twelve-data.live.spec.ts` skipped (`LIVE_TWELVE_DATA` unset to preserve credits) |
| `@signal-engine/database` | `TEST_DATABASE_URL=postgresql://test:test@127.0.0.1:15532/signal_test pnpm --filter @signal-engine/database test` | 13 | 0 | 0 | Ran directly against `se-pg-test` (Turbo strips `TEST_DATABASE_URL` unless passed directly) |
| `@signal-engine/api` | `pnpm test --force` | 37 | 0 | 0 | 6 test files (includes cached/audited AI detail & overview tests) |
| `@signal-engine/worker` | `pnpm test --force` | 36 | 0 | 0 | 3 test files (includes `ingestForex` missing-key safety test) |
| Python Research | `docker run --rm --entrypoint pytest -v "$PWD":/repo -w /repo/services/research signal-engine-staging-research:local -q` | 68 | 0 | 1 | Clean (`21.43s`) |
| **Total** | — | **324** | **0** | **5** | All skips accounted for |

---

## 2. Security, Safety & Data-Integrity Checks

- **Read-only invariants:** `tradingExecution=false`, `autoApproveAllowed=false`, `strategy_configs` `0/6` enabled/approved in staging and production, `TONUSDT` `enabled=f, available=f`.
- **Experiment integrity:** `EXP-08-FORWARD-SHADOW-V1` (`b62f70677f206c08`) and `EXP-09-HTF-A2-BFG-SHADOW-V1` (`f97254aabcaeb0b8`) unmodified; cron wrapper SHA-256 hashes unchanged; `exp08-preflight.patch` remains **INACTIVE**.
- **Secrets:** Zero `.env` secrets, API keys, or tokens exposed in code, logs, or reports.
- **No production changes:** No production deployment, no merge to `main`, no production Telegram messages, and no uncontrolled paid API calls.

---

## 3. Resource Usage (Before vs After)

| Metric | Before (`03:11Z`) | After (`03:19Z`) |
|---|---|---|
| RAM Used / Available | `4.6 GiB` / `3.2 GiB` | `4.7 GiB` / `3.0 GiB` |
| Swap Used / Free | `4.0 GiB` / `3.7 MiB` | `4.0 GiB` / `796 KiB` |
| Disk (`/`) Used / Avail | `77G` (`80%`) / `20G` | `77G` (`80%`) / `20G` |
