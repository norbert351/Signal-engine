# Trade Outcome Simulation Integrity Audit (Stage 1)

**Date:** 2026-11-20  
**Engine Modules:** [trade-outcome.ts](file:///home/deploy/Signal-engine/packages/core/src/trade-outcome.ts) (`outcome-v3`), [shadow-tracker.ts](file:///home/deploy/Signal-engine/packages/core/src/shadow-tracker.ts) (`shadow-lifecycle-v2`)  
**Unit Test Suite:** [risk-outcome-portfolio.spec.ts](file:///home/deploy/Signal-engine/packages/core/src/risk-outcome-portfolio.spec.ts), [shadow-lifecycle.spec.ts](file:///home/deploy/Signal-engine/packages/core/src/shadow-lifecycle.spec.ts)

---

## 1. Defects Found in Existing Simulation (`shadow-lifecycle-v2`)

1. **`realizedR` Mismatch on Partial Exits (`TP1 -> SL` / `TP1 -> EXPIRED`):**
   - In [shadow-tracker.ts](file:///home/deploy/Signal-engine/packages/core/src/shadow-tracker.ts), `buildOutcome()` previously computed `realizedR` from `params.exitPrice` (`tp1FillPrice`) even when `overrideGrossPct` held the blended partial-exit return (`blendedGross`). This caused `realizedR` to report `+2.0R` while `grossReturnPct` and `netR` reflected the blended `50% TP1 + 50% SL` outcome.
   - **Fix Applied:** `buildOutcome()` now computes `realizedR = gross / riskPct` whenever `gross` and `riskPct` are positive, aligning `realizedR` with `grossReturnPct` and `netR`.
2. **Premature `resolved: true` on Open Partial Positions:**
   - When `tp1HitTime !== null` and the candle stream ended before `TP2`, `STOP_LOSS`, or `EXPIRY` (lines 479–496), `evaluateShadowLifecycle()` previously returned `resolved: true` at `tp1FillPrice` without accounting for the open `1 - tp1Alloc` remainder.
   - **Fix Applied:** When `tp2 !== undefined && tp1Alloc > 0 && tp1Alloc < 1`, the outcome now returns `resolved: false` (preserving backward compatibility only for legacy `tp1AllocationPct: 0` in `trackShadowSignalOutcome`).
3. **Cost Granularity & Excursion Timing:**
   - `evaluateShadowLifecycle()` subtracted a single flat `costPct` without per-leg fee/spread/slippage/funding separation or `maeR`/`mfeR`/`timeToMaeMs`/`timeToMfeMs`.
   - **New Authoritative Engine (`outcome-v3`):** [trade-outcome.ts](file:///home/deploy/Signal-engine/packages/core/src/trade-outcome.ts) implements `simulateTradeOutcome()` with full `PositionExitLeg[]` tracking, `TradeCostBreakdown`, `TradeExcursionMetrics`, and explicit `IntrabarPolicy` / `GapPolicy`.

---

## 2. Verification Matrix (LONG & SHORT Symmetry, Intrabar, Gaps, Integrity)

| Verification Case | Expected Behavior | Verified In |
|---|---|---|
| **Profitable & Losing LONG / SHORT** | Exact `realizedR` symmetry (`+2.0R` TP, `-1.0R` SL) | [risk-outcome-portfolio.spec.ts](file:///home/deploy/Signal-engine/packages/core/src/risk-outcome-portfolio.spec.ts) |
| **Invalid Prices / Zero Risk / Wrong-Side Target** | Rejected with `REJECTED_INVALID_SETUP`, `valid: false` | [risk-outcome-portfolio.spec.ts](file:///home/deploy/Signal-engine/packages/core/src/risk-outcome-portfolio.spec.ts) |
| **Same-Candle SL & TP Collision** | Resolved via LTF candles when `>= 2` causal sub-bars exist; otherwise `AMBIGUOUS_INTRABAR` (`resolved: false`, `ambiguous: true`) under `AMBIGUOUS` policy, or stop-first under `CONSERVATIVE_STOP_FIRST` | [risk-outcome-portfolio.spec.ts](file:///home/deploy/Signal-engine/packages/core/src/risk-outcome-portfolio.spec.ts), [shadow-lifecycle.spec.ts](file:///home/deploy/Signal-engine/packages/core/src/shadow-lifecycle.spec.ts) |
| **Gap Through Stop** | Fills at `bar.open` (`GAP_STOP`), never optimistic requested stop | [risk-outcome-portfolio.spec.ts](file:///home/deploy/Signal-engine/packages/core/src/risk-outcome-portfolio.spec.ts) |
| **Gap Through Target** | `REALISTIC_OPEN` fills at `bar.open`; `CONSERVATIVE_CAP_TARGET` caps fill at target price | [risk-outcome-portfolio.spec.ts](file:///home/deploy/Signal-engine/packages/core/src/risk-outcome-portfolio.spec.ts) |
| **Partial Exits (`TP1 -> SL`)** | `50%` TP1 + `50%` SL blended accurately (`realizedR = 0.5R`); `PARTIAL_OPEN` remains `resolved: false` | [risk-outcome-portfolio.spec.ts](file:///home/deploy/Signal-engine/packages/core/src/risk-outcome-portfolio.spec.ts) |
| **Duplicate & Missing Candles** | Duplicate `openTime` bars ignored (`duplicateCandlesIgnored`); missing gaps counted (`missingCandleGapsDetected`) | [risk-outcome-portfolio.spec.ts](file:///home/deploy/Signal-engine/packages/core/src/risk-outcome-portfolio.spec.ts) |
| **Pre-Entry Invalidation & Open Trades** | Invalidated setups return `0R`; open trades have `resolved: false` and are excluded from completed stats | [shadow-lifecycle.spec.ts](file:///home/deploy/Signal-engine/packages/core/src/shadow-lifecycle.spec.ts) |
