# 05 — AI, News and Event Intelligence Acceptance (Area 4)

**Verdict:** **PASS WITH LIMITATIONS**

## 1. DeepSeek AI & Deterministic Fallback
- Inspected [deepseek-research.ts](file:///home/deploy/Signal-engine/packages/core/src/deepseek-research.ts): enforces input token budget (`4000`), cost budget (`$0.05`), 12s `AbortSignal.timeout`, strict JSON schema validation (`validateMarketResearchAiOutput`), circuit breaker (opens 60s after 3 consecutive failures), and automatic deterministic fallback (`providerKey: "deterministic_fallback"`, `usedFallback: true`).
- `DEEPSEEK_API_KEY` is unset in the workspace environment, so live DeepSeek HTTP calls are not active; `GET /api/v1/dashboard/overview` reports `aiStatus: { deepseekConfigured: false, mode: "DETERMINISTIC_FALLBACK" }` and signal detail responses return `usedFallback: true`.
- Verified via `deepseek-research.spec.ts` (3 tests), `signal-pipeline.spec.ts` (5 tests), and `dashboard.controller.spec.ts`.

## 2. News & Event Intelligence
- News ingestion, entity/asset mapping, deduplication, and 7 verification states (`UNVERIFIED`, `SINGLE_SOURCE`, `CORROBORATED`, `CONFLICTING`, `OFFICIAL_SOURCE`, `RETRACTED`, `EXPIRED`) are verified in `@signal-engine/core` (`intelligence.spec.ts`) and `@signal-engine/database` (`system-repository.spec.ts` test #13).
- Publication-time causality prevents future news from affecting earlier market evaluations.

## 3. Limitations
- Live authenticated DeepSeek API verification was not performed because `DEEPSEEK_API_KEY` is not configured (no paid credits purchased).
