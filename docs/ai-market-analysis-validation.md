# AI Market Analysis Validation Report (Stage 7)

**Date:** 2026-11-20  
**Tests:** [deepseek-research.spec.ts](file:///home/deploy/Signal-engine/packages/core/src/deepseek-research.spec.ts)

---

## 1. Validation & Fallback Coverage

- **Registry Check:** Verified `deepseek` is registered in `AiProviderRegistry.listProviders()` with `credentialEnvVar: "DEEPSEEK_API_KEY"`.
- **Missing-Credential Fallback:** Verified `runMarketResearchAiAnalysis()` falls back cleanly to `deterministic_fallback` when `DEEPSEEK_API_KEY` is absent, producing valid `MarketResearchAiOutput` (`input_snapshot_id` preserved).
- **Schema Validation & Cost Accounting:** Verified strict validation of all required string/array fields and `input_snapshot_id` matching on mocked `200 OK` JSON responses.
- **Circuit Breaker:** Verified `3` consecutive `503` failures trip the circuit breaker and short-circuit the `4th` call without invoking `fetch`.
