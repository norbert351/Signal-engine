# 09 — Phased Integration Roadmap

**Date:** 2026-11-21

Per Section 10 rules, **three** high-value, license-clean opportunities are selected for the first implementation milestone, with zero unnecessary microservices:

---

## Phase 1 (Immediate): Parquet / PyArrow Research Catalog (`services/research`)
- **Objective:** Replace 100MB+ JSON dataset parsing with Apache Arrow / Parquet columnar storage (inspired by NautilusTrader `ParquetDataCatalog`).
- **Existing Modules Affected:** `services/research/pyproject.toml`, `services/research/signal_engine_research/backtest.py`, `scripts/collect_extended_crypto_history.mjs`.
- **External Components:** `pyarrow` (Apache-2.0) — no NautilusTrader LGPL runtime needed.
- **Complexity:** Low.
- **Expected Benefit:** ~10x faster dataset load, ~10x smaller disk footprint, deterministic SHA-256 manifest.
- **Testing & Rollback:** Unit tests for Parquet round-trip vs `extended_crypto_19_dataset_v2.json`; rollback is keeping JSON loader.
- **Acceptance Criteria:** Identical candle counts, timestamps, and OHLCV values vs JSON `v2`.

## Phase 2 (Immediate): Clean NumPy Vectorized Pre-Screener + Python `N_eff`/WF Parity (`services/research`)
- **Objective:** Add a pure NumPy/Pandas vectorized hypothesis pre-screener (inspired by `vectorbt`) and mirror `rolling-walk-forward.ts` + `dependence-analysis.ts` in `services/research/signal_engine_research/validation.py`.
- **Existing Modules Affected:** `services/research/signal_engine_research/validation.py`, new `screener.py`.
- **External Components:** None (`numpy`/`pandas` already installed; avoids `vectorbt` Commons Clause).
- **Complexity:** Medium.
- **Expected Benefit:** 10x–50x faster preliminary hypothesis sweeps while preserving `outcome-v3` as authoritative final validator.
- **Testing & Rollback:** Parity tests against TS `runRollingWalkForward` and `analyzeTradeDependence`; isolated new module.
- **Acceptance Criteria:** Pre-screener reproduces trade counts within tolerance; Python WF/`N_eff` matches TS fixtures.

## Phase 3 (Medium-Term): Freqtrade-Inspired Risk Protections & Alert Formatting (`packages/core`, `apps/worker`)
- **Objective:** Study Freqtrade `StoplossGuard` / `CooldownPeriod` (`freqtrade/plugins/protections/`) and `rpc/telegram.py` formatting to add clean TypeScript cluster-loss cooldowns in research and cleaner Telegram summaries.
- **Existing Modules Affected:** `packages/core/src/risk-engine.ts`, `apps/worker/src/format.ts`.
- **External Components:** None (clean-room TypeScript implementation; avoids GPL-3.0).
- **Complexity:** Low.
- **Expected Benefit:** Reduces drawdown clustering in research simulations without lowering promotion gates.
- **Testing & Rollback:** Vitest unit tests in `risk-outcome-portfolio.spec.ts`; feature-flagged in research configs.
- **Acceptance Criteria:** Cooldown protection deterministically blocks consecutive cluster losses in portfolio simulation.
