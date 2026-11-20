# Shadow Evaluation Event Integration (Stage 9)

**Module:** [apps/worker/src/scanner.ts](file:///home/deploy/Signal-engine/apps/worker/src/scanner.ts) (`runShadowEvaluationCycle`)

---

## 1. Event-Driven Shadow Pipeline
1. Syncs `CORE_STRATEGY_REGISTRY` to `strategy_evaluation_registry` (`enabled=false, approved=false`).
2. Loads recent `strategy_signals` into `priorSignals` to preserve re-entry state across worker restarts.
3. Detects canonical events (`detectCanonicalMarketEvents`) and persists them via `upsertCanonicalMarketEvent()` before strategy evaluation.
4. Evaluates each strategy through `evaluateStrategyWithIntegrity({ ..., allowShadowWhenDisabled: true })`.
5. Rejected setups are persisted to `strategy_rejections` and never enter `shadow_signal_evaluations` as `ACTIVE`.
6. Valid shadow candidates are persisted to `strategy_signals` (unique by `signalKey` and `(eventKey, strategyId, strategyVersion, direction, timeframe)`) and `shadow_signal_evaluations` (`evaluationKey: shadow:${signalKey}`).
7. Clusters cycle events (`clusterMarketEvents`) into `market_event_clusters`, updates open shadow evaluations via `evaluateShadowLifecycle()`, and preserves existing active candidates and checkpoints.
