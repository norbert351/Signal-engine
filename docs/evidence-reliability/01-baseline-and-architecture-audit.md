# 01. Baseline and Architecture Audit — Evidence Reliability & Reproducibility

**Date:** 2026-12-01T01:25:36+01:00  
**Branch:** `research/evidence-reliability` (from `07372c4`)  

## 1. Current `market_candles` Data Model (`signal_engine_staging`)

- **Primary Key:** `id uuid` (`gen_random_uuid()`)
- **Natural Unique Key:** `(instrument_id, timeframe, open_time)` (`candle_instrument_tf_open_uq`)
- **Prices & Volume:** `open`, `high`, `low`, `close` (`numeric(28,12)`), `volume` (`numeric(36,12)`)
- **Lifecycle:** `is_complete boolean`, `source varchar(32)`, `ingested_at timestamptz`
- **Current Reproducibility Gap:** `run_nextgen_backtests.py` (`load_candles`) queries all `is_complete = true` rows without a frozen `open_time` ceiling or immutable snapshot manifest, and `eval_sq_symbol` / `evaluate_symbol_strategy` compute splits dynamically via `int(n * 0.50)` and `int(n * 0.75)`. As live candles ingest, `n` grows and historical Train/Val/OOS split boundaries shift.

## 2. Host & Protected-State Baseline

- **Resources (`free -m`, `df -h /`, PSI):** `7941 MB` total RAM, `3224 MB` available, `457 MB` free swap; `18G` free disk; CPU PSI `avg60=63.86`, Memory PSI `avg60=0.08`.
- **Protected State:** `EXP-08` (`b62f70677f206c08`, `RUNNING`), `EXP-09` (`f97254aabcaeb0b8`, `RUNNING`), `EXP-10` (`6c454019d7daddf2`, `OWNER_APPROVED`, `started_at = NULL`), `TONUSDT` (`enabled=f, available=f`), `tradingExecution=false`, `autoPromotionAllowed=false`, `autoRetrainAllowed=false`.
- **Baseline Tests (`07372c4`):** `pnpm -r build` PASS; Core: `33` files / `182` tests; API: `6` files / `38` tests; Worker: `9` files / `59` tests; Python: `14` tests.
