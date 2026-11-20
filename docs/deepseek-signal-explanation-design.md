# DeepSeek Signal Explanation Design (Stage 8)

**Date:** 2026-11-20  
**Module:** [deepseek-research.ts](file:///home/deploy/Signal-engine/packages/core/src/deepseek-research.ts) (`explainSignalWithDeepSeek`)

---

## 1. Bounded Context & Level Preservation
- `explainSignalWithDeepSeek()` appends the deterministic `strategyKey`, `direction`, `entry`, `stopLoss`, and `rewardRisk` to `MarketResearchAiContext` and invokes `runMarketResearchAiAnalysis()` (`mkt-intel-ai-v1`).
- Returns `{ explanation, preservedLevels: { entry, stopLoss, targets } }`; AI output is strictly explanatory and cannot alter prices, direction, eligibility, or publication state.
- Deterministic fallback (`buildDeterministicMarketResearchFallback`) guarantees uninterrupted operation if `DEEPSEEK_API_KEY` is missing, times out, or trips the 3-failure circuit breaker.
