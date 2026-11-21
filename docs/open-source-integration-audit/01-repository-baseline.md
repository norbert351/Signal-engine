# 01 — Repository Baseline Audit

**Date:** 2026-11-21  
**Repository:** https://github.com/norbert351/Signal-engine  
**Current Branch:** `feat/strategy-robustness-forward-validation`  
**Latest Commit:** `d7343ba`  
**Parent Commits:** `3ed5f2d` (`feat/strategy-specialization-regime-research`), `6fa067b` (`feat/signal-risk-and-strategy-recovery`), `9d50862` (`feat/signal-generation-integrity`)  
**Working Tree:** Clean (no uncommitted changes)

---

## 1. Monorepo Architecture & Verified Inventory

| Workspace / Service | Key Modules | Role |
|---|---|---|
| `packages/core` | `market-events.ts`, `event-deduplication.ts`, `reentry-policy.ts`, `signal-pipeline.ts`, `strategy-registry.ts`, `strategies.ts`, `indicators.ts`, `market-structure.ts`, `regime-engine-v2.ts`, `multi-timeframe.ts`, `cross-market.ts`, `trade-outcome.ts`, `cost-model.ts`, `risk-engine.ts`, `portfolio-accounting.ts`, `rolling-walk-forward.ts`, `dependence-analysis.ts`, `qualification-engine.ts`, `shadow-tracker.ts`, `shadow-accounting.ts`, `deepseek-research.ts`, `news-intelligence.ts` | Deterministic signal, event, regime, risk, outcome, portfolio, walk-forward, dependence, and qualification engines |
| `packages/market-data` | `index.ts` (`BinanceUsdMProvider`), `twelve-data.ts` (`TwelveDataProvider`), `validation.ts`, `providers.ts` | Public market data adapters, normalization, and quality checks |
| `packages/database` | `schema.ts`, `drizzle/0001..0019`, `*-repository.ts` | PostgreSQL + Drizzle ORM schema and idempotent repositories |
| `apps/api` | `research.controller.ts`, `signals.controller.ts`, `backtests.controller.ts`, `health.controller.ts`, `operational-security.spec.ts` | NestJS read-only research & monitoring APIs (`tradingExecution: false`) |
| `apps/worker` | `scanner.ts`, `ingestion.ts`, `backtests.ts`, `telegram.ts`, `queues.ts`, `paper-tracker.ts`, `monitoring.ts` | BullMQ workers for ingestion, shadow lifecycle, backtest dispatch, and gated Telegram outbox |
| `services/research` | `backtest.py`, `engine.py`, `strategies.py`, `validation.py`, `job_runner.py`, `api.py` | FastAPI Python backtest & detached research job runner |

---

## 2. Research & Readiness Baseline ([strategy-robustness-and-forward-validation-final-report.md](file:///home/deploy/Signal-engine/docs/strategy-robustness-and-forward-validation-final-report.md))

- **Frozen v1 Dataset:** `full_crypto_19_dataset.json` (`81,719` candles, SHA-256 `bb96721fc06e6b51cd21da3c08ecaffd69cf6edac9b742efb1a6341b65719d45`).
- **Expanded v2 Dataset:** `extended_crypto_19_dataset_v2.json` (`304,304` candles, `19` symbols, `365d` `1h`, `420d` `4h`/`1d`, SHA-256 `b1aaea032388c82baafb9759247f5e42e878f4be77cbdcbd0b6f1127931459c6`).
- **Strategy Qualification:** `0` of `6` original strategies and `0` research variants qualify (`EMA-1H-BASE-365D`: `PF 0.9122`, `DD 92.33%`; `EMA-1H-SHORT-365D`: `PF 1.0913`, `DD 71.94%`, `WF90 28.57%`; `RBR-ALL-365D`: `PF 0.8718`, `DD 44.23%`).
- **Safety Invariants:** `tradingExecution=false`, `0/6` strategies enabled/approved, `TONUSDT` disabled/unavailable, `37` staging `shadow_signal_evaluations` preserved.
