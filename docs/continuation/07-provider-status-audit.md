# 07 — AI Provider Status Consistency Audit

**Date (UTC):** `2026-11-27T18:00Z`  
**Branch:** `ops/final-deployment-signoff`

---

## 1. Root Cause of `awaiting_credentials` Mismatch

- Inspection of staging `signal_engine_staging` database (`ai_providers` table) confirmed all 4 credentialed providers (`anthropic`, `deepseek`, `gemini`, `openai`) had `health_status = 'awaiting_credentials'` and `last_checked_at = NULL`, while `signal-engine-staging-api` and `signal-engine-staging-worker-ingestion` both had `DEEPSEEK_API_KEY` set (`length = 35`).
- Migration `0011_ai_news_event_intelligence.sql` seeded `ai_providers` with `health_status = 'awaiting_credentials'`, and **no runtime path ever updated `ai_providers.health_status` or `last_checked_at`**.
- Additionally, `AiProviderRegistry.listProviders()` in `packages/core/src/ai-engine.ts` only checked `envVar(credentialEnvVar)` and mapped any configured key directly to `"ok"`, conflating *configured* with *verified*.

---

## 2. Source of Truth & 5-State Status Model

Implemented a consistent 5-state model across `packages/core/src/ai-engine.ts` (`AiProviderHealthStatus`, `resolveAiProviderStatus`) and `packages/database/src/intelligence-repository.ts` (`EffectiveAiProviderStatus`, `resolveDbAiProviderStatus`, `listAiProviderStatuses`):

| Status | Meaning | Source of Truth |
|---|---|---|
| `awaiting_credentials` | Credentials missing | `requiresCredentials && !process.env[credentialEnvVar]?.trim()` |
| `configured_unverified` | Credentials set in env, no verified live run/check yet | Env var present, no `verified`/`ok` DB state or non-rejected live `ai_model_runs` |
| `verified` | Provider verified by successful live run/check (or local deterministic engine) | `!requiresCredentials`, or DB `health_status IN ('verified','ok')`, or non-rejected live `ai_model_runs` |
| `unavailable` | Provider enabled & configured, but latest check/circuit breaker indicates outage | DB `health_status IN ('unavailable','error')` or runtime `unavailableProviders` |
| `disabled` | Provider explicitly disabled | `enabled === false` in DB or `disabledProviders` |

- `persistSignalAiRun()` now updates `ai_providers.health_status = 'verified'` and `last_checked_at = now()` inside the transaction whenever a non-rejected live provider run is persisted.
- `listAiAnalyses()`, `IntelligenceController.overview()`, and `DashboardController.overview()` expose the resolved provider statuses without ever printing or exposing API keys.
- No paid API calls were made during this audit or implementation; status resolution uses existing runtime/DB evidence and controlled mocks in tests.
