# 10 — Signal Lifecycle and Performance Feedback Audit

Audited across `scanner.ts`, `shadow-tracker.ts`, `forward-shadow-engine.ts`, and `trade-outcome.ts`:
- **Detection -> Qualification:** `evaluateStrategyWithIntegrity` records rejected setups via `persistStrategyRejectionDb` with explicit `rejectionCode` and `stage`.
- **Duplicate Prevention:** `computeSignalIdentity` (`sig-id-v1`) + `InMemoryEventDeduplicationStore` + DB unique `signal_key` prevent duplicate signal inflation.
- **Open Signal Tracking:** `runShadowEvaluationCycle` tracks open evaluations via `listOpenShadowEvaluations(200)` and `evaluateShadowLifecycle`; unresolved signals remain `PENDING` and are not counted as completed trades.
- **Ambiguous Intrabar & Partial Exits:** `simulateTradeOutcome` (`outcome-v3`) explicitly classifies simultaneous SL/TP intrabar hits as `AMBIGUOUS` (excluded from clean win/loss counts) and accounts for partial exits and `cost-v2-20bps` fees/slippage.
- **Performance Feedback:** `buildShadowPeriodReport` aggregates daily/weekly reports into `shadow_reports` with rejection breakdowns and regime attribution.
