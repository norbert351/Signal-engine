# Strategy Evaluation Registry (Stage 6)

**Modules:**
- [packages/core/src/strategy-registry.ts](file:///home/deploy/Signal-engine/packages/core/src/strategy-registry.ts)
- [packages/database/src/schema.ts](file:///home/deploy/Signal-engine/packages/database/src/schema.ts) (`strategy_evaluation_registry`)

---

## 1. Registered Strategies & Safety Invariants
All six original strategies (`ema-trend-pullback`, `range-breakout-retest`, `support-resistance-rejection`, `market-structure-continuation`, `trend-reversal-momentum`, `volatility-expansion-breakout`) are registered in `CORE_STRATEGY_REGISTRY` with:
- `enabled: false`
- `approved: false`
- Deterministic `configHash`, `requiredEventTypes`, `requiredDataFields`, `requiredIntelligenceContext`, `riskConstraints`, `reentryPolicy`, and `validationVersion: "sig-pipe-v2"`.

## 2. Publication & Research Guards
- `StrategyEvaluationRegistry.assertCanPublish(strategyId)` throws an error if a strategy is unregistered, `isResearchOnly: true`, `!approved`, or `!enabled`.
- `registerResearchVariant()` forces `enabled: false, approved: false, isResearchOnly: true`, ensuring research experiments cannot alter production approval status.
- `syncStrategyEvaluationRegistryDb()` persists registry metadata to `strategy_evaluation_registry` with `enabled = false, approved = false`.
