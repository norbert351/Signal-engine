# Shadow Evidence Audit (Stage 0)

**Date:** 2026-11-20  
**Branch:** `feat/signal-performance-validation` (branched from `feat/continuous-shadow-validation` at `b6f0e8c7be5ebab158f49df45306b75545989c29`)

## 1. Summary of the 37 Persisted Shadow Evaluations in `signal_engine_staging`
- **Total rows:** `37` (`eligible = false` for all `37`, `lifecycle_state = 'ACTIVE'`, `outcome_status = 'PENDING'`, `resolved = false`, `ambiguous = false`).
- **Direction:** `37/37` `SHORT` (reflecting the bearish market structure in the latest crypto bars).
- **Breakdown by Strategy & Timeframe:**
  - `ema-trend-pullback` `15m`: `2` rows (`SOLUSDT`, `BCHUSDT`) — both failed `quantitative_validation_failed` (`Costed R:R eroded below minimum realistic threshold`: `1.4429`, `1.5462`) in addition to `strategy_disabled` / `strategy_unapproved`.
  - `ema-trend-pullback` `4h`: `2` rows — blocked only by `strategy_disabled` + `strategy_unapproved` (quantitatively valid).
  - `market-structure-continuation` `1d`: `13` rows — all had `intelligence_insufficient_data` (plus `Stop distance exceeds policy` on a subset).
  - `market-structure-continuation` `1h`: `14` rows — mix of quantitatively valid (`strategy_disabled` + `strategy_unapproved` only) and `quantitative_validation_failed` (`Costed R:R 1.1281` or `Stop distance exceeds policy`).
  - `market-structure-continuation` `4h`: `6` rows — mix of quantitatively valid and `Stop distance exceeds policy`.

## 2. Semantic Inconsistency Found
- `runShadowEvaluationCycle()` in `apps/worker/src/scanner.ts` persisted **every** evaluation with `lifecycleState: "ACTIVE"` and `outcomeStatus: "PENDING"`, even when `risk.valid === false` or `intelligence_insufficient_data` occurred.
- **Required Fix:** Quantitatively rejected evaluations (`risk.valid === false` or data/intelligence blockers) must be persisted as `lifecycleState: "CANCELLED"` (not `ACTIVE` hypothetical trades) so they do not pollute open shadow trade tracking.
