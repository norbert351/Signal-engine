# 02 — Complete Implementation Inventory

**Date:** 2026-11-21

| Component | Source Paths | Status | Notes |
| --- | --- | --- | --- |
| **Trade Outcome Engine (`outcome-v3`)** | `packages/core/src/trade-outcome.ts` | **COMPLETE** | Authoritative LTF collision, `AMBIGUOUS_INTRABAR`, gap fills, MAE/MFE |
| **Portfolio Accounting & Cooldown** | `packages/core/src/portfolio-accounting.ts` | **COMPLETE** | Chronological equity, concurrency/cluster caps, consecutive-loss cooldown |
| **Rolling Walk-Forward & Dependence** | `packages/core/src/{rolling-walk-forward,dependence-analysis,qualification-engine}.ts` | **COMPLETE** | Purged/embargoed WF, `N_eff`, block bootstrap, qualification gates |
| **Regime Engine & Market Events** | `packages/core/src/{regime-engine-v2,market-events,shadow-tracker}.ts` | **COMPLETE** | Causal 4D regime, `evt-v1`, shadow lifecycle |
| **Market Data & Workers & API** | `packages/market-data/`, `apps/worker/src/{scanner,telegram}.ts`, `apps/api/src/research.controller.ts` | **COMPLETE** | Binance USD-M, Twelve Data, Telegram outbox, read-only APIs |
| **Parquet Historical Catalog** | `services/research/signal_engine_research/catalog.py`, `services/research/scripts/export_parquet_catalog.py` | **COMPLETE** | Hive-partitioned Parquet (`304,304` rows, `76` partitions, `snappy`) + JSON fallback |
| **Vectorized Screening** | `services/research/signal_engine_research/vectorized_screening/`, `services/research/signal_engine_research/screener.py` | **COMPLETE** | Consolidated causal `ema` helper; non-authoritative pre-screener |
| **Python Validation Parity** | `services/research/signal_engine_research/validation.py`, `tests/parity/validation-fixtures.json` | **COMPLETE** | Exact parity with TS `runRollingWalkForward` and `analyzeTradeDependence` |
| **Job Runner Resource Tests** | `services/research/tests/test_job_runner.py` | **COMPLETE** (Repaired) | Isolated unit tests via deterministic resource snapshots; `128 MB` swap guard preserved |
