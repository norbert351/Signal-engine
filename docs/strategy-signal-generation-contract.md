# Strategy Signal Generation Contract (Stage 3)

**Module:** [packages/core/src/signal-pipeline.ts](file:///home/deploy/Signal-engine/packages/core/src/signal-pipeline.ts)

---

## 1. Ten-Stage Processing Pipeline
`evaluateStrategyWithIntegrity()` enforces strict separation across:
1. **Market Observation:** Closed candles only (`complete === true`), data-quality gate (`STALE`/`INVALID`/`UNAVAILABLE` -> `STALE_DATA`).
2. **Event Detection:** `detectCanonicalMarketEvents()` extracts canonical events from closed history.
3. **Event Confirmation & Registration:** Canonical events are registered with deterministic `eventKey`.
4. **Setup Detection:** `evaluateStrategy()` evaluates the strategy and binds the setup to its qualifying canonical `MarketEvent` via `selectQualifyingEventForStrategy()`.
5. **Deduplication & Re-Entry:** `checkEventConsumptionEligibility()` and `evaluateReentryPolicy()` block repeated signals from the same event or active open positions.
6. **Quantitative Validation:** `validateSignalLevels()` checks directional SL/TP ordering and minimum reward/risk.
7. **Intelligence & Causal MTF Validation:** `buildMarketIntelligenceSnapshot()` and `evaluateSignalWithIntelligence()` verify MTF causal alignment.
8. **Risk Validation:** `assessSignalRisk()` checks stop distance and costed reward/risk.
9. **Signal Eligibility & Identity:** `computeSignalIdentity()` generates `sig_<32-hex>`. Disabled/unapproved strategies are rejected (`STRATEGY_DISABLED` / `STRATEGY_UNAPPROVED`) unless explicitly running in non-publishing shadow evaluation mode (`allowShadowWhenDisabled: true`).
10. **Outcome Tracking / Rejection Persistence:** Eligible/shadow candidates proceed to lifecycle tracking; rejected setups are persisted to `strategy_rejections` with explicit `RejectionCode` and never enter the active signal lifecycle.
