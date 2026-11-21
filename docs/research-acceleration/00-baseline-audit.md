# Phase 0 — Baseline Audit

**Date:** 2026-11-21  
**Branch:** `feat/research-acceleration-alpha-discovery` (from `feat/targeted-open-source-improvements`)  
**Protected Datasets Verified (Immutable):**
- `full_crypto_19_dataset.json`: `81,719` candles, SHA-256 `bb96721fc06e6b51cd21da3c08ecaffd69cf6edac9b742efb1a6341b65719d45`
- `extended_crypto_19_dataset_v2.json`: `304,304` candles, SHA-256 `b1aaea032388c82baafb9759247f5e42e878f4be77cbdcbd0b6f1127931459c6`

---

## 1. Repository State & Existing Infrastructure

- **Authoritative TS Engines (`packages/core/src/`):** `trade-outcome.ts` (`outcome-v3`), `portfolio-accounting.ts` (including `cooldownAfterConsecutiveLosses`), `rolling-walk-forward.ts`, `dependence-analysis.ts`, `qualification-engine.ts`, `regime-engine-v2.ts`, `market-events.ts`.
- **Python Research (`services/research/signal_engine_research/`):** `catalog.py` (skeleton), `screener.py` (EMA-only skeleton), `validation.py` (`compute_dependence_stats` added, rolling/expanding WF with purging/embargo still missing in Python), `job_runner.py`.
- **Gaps to Close in This Milestone:**
  1. Partitioned Parquet export script (`export_parquet_catalog.py`), full 304,304-row round-trip verification, and multi-trial JSON vs Parquet benchmark.
  2. Dedicated `vectorized_screening/` package covering Hypotheses A, B, and C.
  3. Full Python/TypeScript validation parity (`run_rolling_walk_forward` + `compute_dependence_stats`) verified against shared fixtures.
  4. Historical Binance USD-M funding-rate audit for Hypothesis C (`HYP-FUNDING-PRICE-CONFIRMATION`).
  5. Pre-registered evaluation of Hypotheses A, B, and C through both vectorized pre-screening and authoritative TS `outcome-v3` + `qualification-engine`.
