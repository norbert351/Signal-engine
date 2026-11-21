# 10 — EXP-09 Launch Preflight Report

- **Code Readiness:** `HTF_A2_BFG_FROZEN_SPEC`, `HTF_A2_BFG_CONFIG_HASH` (`f97254aabcaeb0b8`), `evaluateCanonicalHtfA2Bfg`, `EXP09_FORWARD_EXPERIMENT_ID`, `EXP09_FROZEN_SPEC`, and `EXP09_FROZEN_CONFIG_HASH` are built, typechecked, and unit-tested.
- **Database Readiness:** `research_forward_experiments`, `research_forward_signals`, and `research_forward_audit_logs` are verified across 20 migrations (`13/13` DB integration tests passing on `se-pg-test`).
- **Safety Invariants Verified:**
  - `EXP-09-HTF-A2-BFG-SHADOW-V1` does **not** exist in `research_forward_experiments` (`0` rows).
  - No cron, worker, or launch script has been started for `EXP-09`.
  - `EXP-08-FORWARD-SHADOW-V1` remains `RUNNING` untouched.
  - `tradingExecution = false`, `autoApproveAllowed = false`, `TONUSDT` disabled, `0` enabled/approved strategies.
- **Awaiting:** Explicit separate owner authorization before initializing or starting `EXP-09`.
