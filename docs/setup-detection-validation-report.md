# Setup Detection Validation Report (Stage 4)

**Date:** 2026-11-20  
**Tests:** [signal-pipeline.spec.ts](file:///home/deploy/Signal-engine/packages/core/src/signal-pipeline.spec.ts)

---

## 1. Verification Results
- Verified `detectSetups()` detects `TREND_CONTINUATION` (`CONFIRMED`) on EMA pullback + reclaim candles.
- Verified `advanceSetupLifecycle()` transitions `CONFIRMED -> EVALUATED` on strategy evaluation and `CONFIRMED -> EXPIRED` when `closeTime > expiresAt`.
- Verified `STALE`, `INVALID`, and `UNAVAILABLE` data-quality states return `0` setups.
