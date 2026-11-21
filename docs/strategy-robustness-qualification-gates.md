# Strategy Robustness Qualification Gates (Stage 12)

**Date:** 2026-11-20  
**Module:** [qualification-engine.ts](file:///home/deploy/Signal-engine/packages/core/src/qualification-engine.ts) (`evaluateQualificationMaturity`)  
**Unit Tests:** [robustness-validation.spec.ts](file:///home/deploy/Signal-engine/packages/core/src/robustness-validation.spec.ts)

---

## 1. Qualification Maturity States & Hard Gates

Supported states: `INSUFFICIENT_DATA`, `INSUFFICIENT_SAMPLE`, `IMPLEMENTATION_FAILURE`, `FAILED`, `DEGRADED`, `INCONCLUSIVE`, `RESEARCH_CANDIDATE`, `FORWARD_SHADOW_OBSERVATION`, `QUALIFIED_FOR_REVIEW`, `APPROVED`.

Mandatory passing gates (never lowered):
- `totalTrades >= 100`
- `oosTrades >= 30`
- `effectiveSampleSize >= 30` (cluster-adjusted `N_eff`)
- `overallPf >= 1.0`
- `oosPf >= 1.15`
- `oosNetExpectancy > 0`
- `maxDrawdownPct <= 20%`
- `walkForwardPositiveRatio >= 0.50`
- `crossSymbolConsistent === true`
- `noLookahead === true` and `noDuplicateEventInflation === true`
- `autoApproveAllowed: false` (no strategy can be auto-approved).
