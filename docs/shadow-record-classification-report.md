# Shadow Record Classification Report (Stage 0)

**Date:** 2026-11-20  
**Branch:** `feat/signal-performance-validation`

## Classification Categories
1. **Detected Setups:** `94` raw setups detected during `shadow_staging_verify_1`.
2. **Quantitatively Rejected Evaluations:** Evaluations blocked by `quantitative_validation_failed` (`Costed R:R` below threshold, `Stop distance exceeds policy`) or `intelligence_insufficient_data`. Must be classified `CANCELLED` (not `ACTIVE`).
3. **Shadow-Eligible Hypothetical Candidates:** Evaluations blocked *only* by `strategy_disabled` and `strategy_unapproved` (`risk.valid === true`, data quality valid). These remain `ACTIVE` / `PENDING` for forward candle outcome tracking.
4. **Completed / Ambiguous / Expired / Invalidated:** Currently `0` resolved (`37` created at the latest available candle close; awaiting subsequent completed candles).
