# DeepSeek Market Intelligence Integration (Stage 7)

**Date:** 2026-11-20  
**Modules:** [ai-engine.ts](file:///home/deploy/Signal-engine/packages/core/src/ai-engine.ts), [deepseek-research.ts](file:///home/deploy/Signal-engine/packages/core/src/deepseek-research.ts)

---

## 1. Architecture & Responsibilities
- Added `deepseek` (`DEEPSEEK_API_KEY`, `https://api.deepseek.com/chat/completions`, `deepseek-chat`) as the primary external AI provider in `AiProviderRegistry.listProviders()` and `AiProviderRegistry.invokeDeepSeek()`.
- Implemented `runMarketResearchAiAnalysis()` (`mkt-intel-ai-v1`) in `deepseek-research.ts` for bounded, schema-validated market intelligence commentary.
- **Strict Authority Boundary:** AI receives only a bounded structured snapshot (`inputSnapshotId`, `dataQualityState`, `candleTimestamps`, `primaryRegime`, `structuralAlignment`, `relevantLevels`, `crossMarketObservations`, sanitized `verifiedEvents`, `knowledgeCitations`) and can never compute or alter `entry`, `stopLoss`, `targets`, or strategy eligibility.

## 2. Cost Control, Circuit Breaker & Fallback
- **Budgets:** `maxInputTokens = 4000`, `maxCostUsd = 0.05` (per-request), `max_tokens = 900`, `timeoutMs = 12,000`.
- **Circuit Breaker:** Opens for `60s` after `3` consecutive external failures, immediately routing to `buildDeterministicMarketResearchFallback()` (`deterministic_fallback`).
- **Prompt Injection Defense:** All untrusted event/news titles pass through `sanitizeUntrustedArticleText()` before prompt construction.
