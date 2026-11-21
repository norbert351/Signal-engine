# 03 — Verified Gaps & Ranked Implementation Priorities

**Date:** 2026-11-21

Only **4** verified gaps warrant code changes; all other capabilities are **COMPLETE / RETAINED**:

1. **Priority 1 — Parquet Historical Data Catalog (`services/research/signal_engine_research/catalog.py`):**
   - *Gap:* `extended_crypto_19_dataset_v2.json` (`304,304` candles, ~49MB) must be parsed in full into Python dicts/lists on every script run.
   - *Solution:* Deterministic JSON -> partitioned/columnar Parquet conversion (`pyarrow`) with SHA-256 provenance, date/symbol/timeframe filtering, and round-trip verification.
2. **Priority 2 — Clean-Room Vectorized Pre-Screener (`services/research/signal_engine_research/screener.py`):**
   - *Gap:* Hypothesis sweeps across 304k candles take 3–15 minutes in bar-by-bar loops.
   - *Solution:* Pure NumPy/Pandas vectorized causal pre-screener (studying `vectorbt`) to screen hypotheses in <1s before passing candidates to authoritative `outcome-v3`.
3. **Priority 3 — Python `validation.py` Dependence & Block Bootstrap Parity (`services/research/signal_engine_research/validation.py`):**
   - *Gap:* TS `dependence-analysis.ts` has `N_eff` and block bootstrap, while Python `validation.py` lacks them.
   - *Solution:* Add `compute_dependence_stats()` in-place to `validation.py`.
4. **Priority 4 — Consecutive-Loss Cooldown Protection (`packages/core/src/portfolio-accounting.ts`):**
   - *Gap:* `PortfolioSimulationConfig` supports concurrency/symbol/cluster caps, but lacks a consecutive-loss cooldown guard (Freqtrade `StoplossGuard` pattern).
   - *Solution:* Add optional `cooldownAfterConsecutiveLosses` + `cooldownDurationMs` to `simulateChronologicalPortfolio()`.
