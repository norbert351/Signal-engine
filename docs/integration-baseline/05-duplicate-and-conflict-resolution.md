# 05 — Duplicate and Conflict Resolution

1. **Git Merge Conflicts:** None (`0` conflicting files between `feat/research-acceleration-alpha-discovery` and `feat/targeted-open-source-improvements`).
2. **Vectorized Screening Consolidation:**
   - Track B introduced `screener.py` (`screen_ema_pullback_vectorized`), while Track A introduced `vectorized_screening/` (`features.py`, `hypotheses.py`, `manifests.py`, `screener.py`).
   - Updated `screener.py` to reuse `ema` from `vectorized_screening.features` while retaining `screen_ema_pullback_vectorized` for backward compatibility with `test_catalog_screener_dependence.py`.
3. **Validation Parity:**
   - `services/research/signal_engine_research/validation.py` contains one unified implementation of `compute_dependence_stats()` and `run_rolling_walk_forward()`, verified against `tests/parity/validation-fixtures.json`.
4. **Cooldown Protection:**
   - Consecutive-loss cooldown (`cooldownAfterConsecutiveLosses`, `cooldownDurationMs`) lives solely in `packages/core/src/portfolio-accounting.ts` (not duplicated in scanner, event engine, or shadow tracker) and is disabled by default unless configured.
