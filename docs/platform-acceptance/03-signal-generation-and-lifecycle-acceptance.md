# 03 — Signal Generation and Lifecycle Acceptance (Area 2)

**Verdict:** **PASS**

## 1. End-to-End Pipeline Verification
- **Ingestion & Completeness**: `readRecentCandles` in [scanner-repository.ts](file:///home/deploy/Signal-engine/packages/database/src/scanner-repository.ts) filters `eq(candles.isComplete, true)`. `toCoreCandles` in [dashboard.controller.ts](file:///home/deploy/Signal-engine/apps/api/src/dashboard.controller.ts) also enforces `.filter((row) => row.isComplete)` as defense-in-depth.
- **Canonical Event & Signal Identity**: Verified via `@signal-engine/core` tests (`signal-integrity.spec.ts`, `signal-pipeline.spec.ts`, `shadow-lifecycle.spec.ts`, `htf-alpha-engine.spec.ts`, `forward-shadow-engine.spec.ts`) covering deterministic event/signal keys, duplicate suppression, lifecycle transitions, expiry, and invalidation.
- **Entry, Stop-Loss, Targets & Symmetry**: Verified via `htf-alpha-engine.spec.ts`, `strategies.spec.ts`, and `scenarios.spec.ts` for LONG/SHORT symmetry, costed R:R, stop distance, and zero future candle leakage.
- **Outcome-v3 & Portfolio Risk**: Verified via `risk-outcome-portfolio.spec.ts` and `crash-cluster-risk.spec.ts` (partial exits, leg weights, transaction costs, ambiguous intrabar handling, MAE/MFE, cluster-risk limits).
- **Database Persistence & Idempotency**: Verified via `@signal-engine/database` `system-repository.spec.ts` (13 integration tests on `se-pg-test`) and `@signal-engine/worker` (`operational.spec.ts`, `backtests.spec.ts`, `paper-math.spec.ts`).
