# Shadow Evaluation Reconciliation Report (Stage 0)

**Date:** 2026-11-20  
**Branch:** `feat/signal-performance-validation`

## 1. Reconciliation Execution
- Executed `reconcileShadowEvaluations()` directly against all `37` rows in `signal_engine_staging.shadow_signal_evaluations` and `74` rows in `shadow_signal_transitions`.
- **Result:** `{"valid":true,"checked":37,"discrepancies":[]}`.
- **Checkpoints:** `76` (`19` crypto symbols × `4` timeframes `15m`, `1h`, `4h`, `1d`).
- **Job Runs:** `2` (`shadow_staging_verify_1` `PARTIAL` `6,326 ms`, `shadow_staging_verify_2` `PARTIAL` `3,029 ms` with `0` duplicates).
- **Daily Report:** `daily:2026-11-20` (`shadow-lifecycle-v2`).

## 2. Findings
- Structural transition integrity (`DETECTED -> ACTIVE`) is `100%` consistent (`0` missing or non-monotonic transitions).
- No duplicate `evaluation_key` records exist.
- Semantic classification requires separating quantitatively valid shadow candidates from risk/data-rejected setups (`CANCELLED`).
