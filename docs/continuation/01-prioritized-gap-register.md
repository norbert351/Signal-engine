# 01 — Prioritized Gap Register

**Date (UTC):** `2026-11-22T03:15Z`  
**Basis:** Review of `docs/deployment-signoff/01..12*.md` plus direct codebase and runtime inspection.

---

## Critical

1. **EXP-08 Hourly Shadow Stalled by Legacy Swap Gate (Owner Authorization Required)**
   - **Evidence:** `/tmp/exp08-forward-shadow.log` shows 7 consecutive hourly skips (`2026-11-21T21:02Z`–`2026-11-22T03:02Z`) due to `free_swap_mb` (`0–109 MB`) while `availMemMb` is `~3.2 GiB`.
   - **Actionable Status:** Blocked by operating restriction #7 (`docs/final-deployment-qualification/exp08-preflight.patch` must not be activated without `OWNER_AUTHORIZED=yes`).
2. **Forex / Metals Zero Candles (`twelve_data`)**
   - **Evidence:** Staging DB has `0` forex candles; `signal-engine-staging-worker-ingestion` has `TWELVE_DATA_API_KEY=""` and `FOREX_SYMBOLS=EUR_USD,GBP_USD`. Additionally, `ingestForex()` in `apps/worker/src/ingestion.ts` skips `fetchInstrumentMetadata()` / `updateInstrumentMetadata()` (unlike `ingestSymbol()`) and does not persist Twelve Data quota/budget state to `system_health`.
   - **Actionable Status:** Code improvements to `ingestForex()` and Twelve Data quota/availability observability can be implemented and unit-tested now; live staging ingestion requires container env refresh and must respect the 8 req/min and 640/day safety budget.

## High

3. **AI Signal Explanation & Market Research Calls Lack Caching & DB Audit Persistence**
   - **Evidence:** `apps/api/src/dashboard.controller.ts` calls `explainSignalWithDeepSeek()` (on `/dashboard/signals/:key`) and `runMarketResearchAiAnalysis()` (on `/dashboard/market-intelligence`) on-demand, and `packages/core/src/deepseek-research.ts` returns `MarketResearchAiResult` without persisting to `ai_model_runs` / `ai_usage_records` / `ai_validation_results` or deduplicating by `inputSnapshotId`. Repeated dashboard views can trigger duplicate uncached DeepSeek API calls with no DB audit trail.
   - **Actionable Status:** High-impact safe improvement — add DB persistence + snapshot-keyed caching/cooldown and full unit/integration tests using mocks (no uncontrolled live API calls).
4. **Intelligence Worker (`apps/worker/src/intelligence-worker.ts`) Not Wired into `apps/worker/src/main.ts`**
   - **Evidence:** `apps/worker/src/main.ts` only registers `["ingestion", "scanner", "paper", "notifications", "backtests", "monitor"]`. `intelligence-worker.ts` defines processors for `ALL_INTELLIGENCE_QUEUES`, which `monitoring.ts` checks, but no worker process in `main.ts` starts them.
   - **Actionable Status:** Can be safely wired as an optional/explicit worker role (or documented/tested cleanly) without changing default production behavior or enabling event strategies.
5. **Host Node.js Version (`v22.23.2`) vs Standardized `engines` (`>=24.0.0 <25.0.0`)**
   - **Evidence:** Containers run `v24.22.3`, while host `/usr/bin/node` is `v22.23.2`.

## Medium

6. **`ai_providers` DB Table `health_status` Stale (`awaiting_credentials`)**
   - **Evidence:** `ai_providers` table in staging DB shows `deepseek` as `awaiting_credentials` while `DEEPSEEK_API_KEY` is configured in env.
7. **Dashboard AI Observability Missing Token/Cost/Fallback Audit Summary**
   - **Evidence:** Dashboard `Overview` and `Settings` show `aiStatus.mode` (`DEEPSEEK_LIVE` vs `DETERMINISTIC_FALLBACK`), but do not surface persisted `ai_model_runs` counts, fallback rate, validation rejections, or estimated cost.
8. **Notification Outbox / Telegram Disabled Observability**
   - **Evidence:** When `TELEGRAM_BOT_TOKEN` is unset, `deliverPending()` skips silently in logs; surfacing outbox skipped/disabled counts cleanly improves operational clarity.

## Low

9. **Defunct `[node] <defunct>` Zombie Processes on Host**
   - **Evidence:** `ps aux` shows accumulated defunct node processes from prior host/container runs.
10. **Production Containers Still on Node `v22.23.5`**
    - **Evidence:** Expected until owner approves production deployment.
