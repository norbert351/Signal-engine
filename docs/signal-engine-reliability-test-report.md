# Signal Engine Reliability Test Report (Stage 12)

**Date:** 2026-11-20  
**Tests:** `packages/market-data/src/providers.spec.ts`, `packages/core/src/deepseek-research.spec.ts`, `packages/core/src/market-intelligence-snapshot.spec.ts`, `apps/worker/src/operational.spec.ts`, `apps/worker/src/backtests.spec.ts`

---

## 1. Failure & Resilience Matrix

| Failure Mode | Mechanism Verified | Test Evidence |
|---|---|---|
| Missing / Stale / Invalid Candles | `assessMarketDataQuality` -> `STALE`/`INVALID`/`UNAVAILABLE` hard-blocks signals | `providers.spec.ts` (`11/11`), `market-intelligence-snapshot.spec.ts` (`2/2`) |
| Provider Timeout / 429 / Outage | Twelve Data `429` no-retry & timeout sanitization; Binance malformed row rejection | `twelve-data.spec.ts` (`33/33`), `providers.spec.ts` |
| DeepSeek Failure / Timeout / Missing Key | `3`-failure circuit breaker + deterministic fallback | `deepseek-research.spec.ts` (`3/3`) |
| Duplicate Jobs / Retries | Idempotent `dedupeKey` on signals & `evaluationKey` on shadow evaluations | `operational.spec.ts` (`8/8`), `backtests.spec.ts` (`22/22`) |
| Unresolved Shadow Signals | `trackShadowSignalOutcome` keeps `resolved: false`, `netReturnPct: null` | `signal-pipeline.spec.ts` (`4/4`) |
