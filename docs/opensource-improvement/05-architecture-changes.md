# 05 — Architecture Changes

**Date:** 2026-11-21  
**Branch:** `feat/targeted-open-source-improvements` (parent: `b4dd15e`)

---

## Summary of Changes
No new services, database tables, API routes, or scheduled jobs were introduced. All 4 targeted improvements were integrated directly into existing modules while preserving Signal Engine's authoritative TypeScript validation and execution-free architecture (`tradingExecution=false`).

## 1. Parquet / PyArrow Historical Research Catalog (**IMPROVED**)
- **Files:**
  - [catalog.py](file:///home/deploy/Signal-engine/services/research/signal_engine_research/catalog.py)
  - [pyproject.toml](file:///home/deploy/Signal-engine/services/research/pyproject.toml) (added `pyarrow>=18,<20`, Apache-2.0)
- **Change:** Added deterministic JSON-to-Parquet conversion (`convert_json_to_parquet`) with dataset SHA-256 provenance, `load_parquet_candles` with symbol/timeframe/timestamp filtering and column projection, and `verify_parquet_roundtrip`. Original JSON datasets remain unmodified.
- **Open-Source Reference:** `apache/arrow` (`pyarrow`, Apache-2.0) and NautilusTrader `ParquetDataCatalog` schema/filtering pattern (studied only).

## 2. Clean-Room Vectorized Research Pre-Screener (**IMPROVED**)
- **Files:**
  - [screener.py](file:///home/deploy/Signal-engine/services/research/signal_engine_research/screener.py)
- **Change:** Implemented `screen_ema_pullback_vectorized` using existing `numpy` and `pandas` (BSD-3-Clause) with strictly causal EMA/ATR/rolling features and `authoritative: False` tagging. `outcome-v3` remains authoritative for final validation.
- **Open-Source Reference:** `polakowo/vectorbt` signal-array screening pattern (studied only; avoided Commons Clause license).

## 3. Python `validation.py` Statistical Dependence Parity (**IMPROVED**)
- **Files:**
  - [validation.py](file:///home/deploy/Signal-engine/services/research/signal_engine_research/validation.py)
- **Change:** Added `compute_dependence_stats()` mirroring TypeScript [dependence-analysis.ts](file:///home/deploy/Signal-engine/packages/core/src/dependence-analysis.ts) (`N_eff` via 4h cluster ICC proxy, 95% cluster CI, deterministic block bootstrap CI, Bonferroni $\alpha$).

## 4. Consecutive-Loss Cooldown Protection (**IMPROVED**)
- **Files:**
  - [portfolio-accounting.ts](file:///home/deploy/Signal-engine/packages/core/src/portfolio-accounting.ts)
- **Change:** Added optional `cooldownAfterConsecutiveLosses` and `cooldownDurationMs` to `PortfolioSimulationConfig` and `simulateChronologicalPortfolio()`, resetting per-symbol loss streaks on positive `netR` and suppressing re-entry until cooldown expiry.
- **Open-Source Reference:** `freqtrade/freqtrade` `StoplossGuard` concept (studied only; clean-room TypeScript implementation, no GPL-3.0 code imported).

## 5. Retained Without Modification (**RETAINED**)
- Market data providers (`packages/market-data`), market intelligence & regime (`regime-engine-v2.ts`, `market-structure.ts`, `multi-timeframe.ts`), canonical event & deduplication (`market-events.ts`, `event-deduplication.ts`, `reentry-policy.ts`), `outcome-v3` (`trade-outcome.ts`), Telegram outbox & formatting (`apps/worker/src/{telegram,format}.ts`), AI intelligence (`deepseek-research.ts`), and read-only APIs/DB schema (`0001..0019`).
