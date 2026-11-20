# Deterministic Signal Engine Audit (Stage 5)

**Date:** 2026-11-20  
**Modules:** [strategies.ts](file:///home/deploy/Signal-engine/packages/core/src/strategies.ts), [scanner.ts](file:///home/deploy/Signal-engine/apps/worker/src/scanner.ts)

---

## 1. Strategy & Level Authority Verification
- **Strategies (`6` v1):** `ema-trend-pullback`, `range-breakout-retest`, `support-resistance-rejection`, `market-structure-continuation`, `trend-reversal-momentum`, `volatility-expansion-breakout`. All `6` remain `enabled=false, approved=false` in `signal_engine_staging`.
- **Direction Symmetry:** Both `LONG` and `SHORT` are evaluated symmetrically from deterministic HTF/entry rules (no AI sentiment inference).
- **Entry / SL / TP:** Entry uses closed-candle close (`last.close`), stop-loss uses deterministic structural + `ATR` invalidation, and targets are strictly ordered by `minRewardRisk` (`2.0`) and `target2Multiple` (`3.0`).
- **Idempotency & Lifecycle:** `scanner.ts` deduplicates via `${symbol}:${timeframe}:${strategyKey}:v${version}:${triggerCloseTime}` and `signal_records` tracks `PENDING -> ACTIVE -> PARTIALLY_FILLED -> TARGET_1_HIT | TARGET_2_HIT | STOP_LOSS_HIT | EXPIRED | INVALIDATED | CLOSED`.
