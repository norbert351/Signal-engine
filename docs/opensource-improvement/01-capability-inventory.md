# 01 — Repository-Wide Capability Inventory & Duplicate Prevention Audit

**Date:** 2026-11-21  
**Branch:** `feat/targeted-open-source-improvements` (from `feat/strategy-robustness-forward-validation` at `b4dd15e`)

---

## Capability Inventory

| Capability | Existing Implementation (Exact Paths) | Existing Tests | Current Behavior & Verified Weakness | Classification | Action |
|---|---|---|---|---|---|
| **Market Data Providers** | `packages/market-data/src/{index,twelve-data,validation,providers}.ts`, `apps/worker/src/ingestion.ts` | `providers.spec.ts`, `twelve-data.spec.ts` | Binance USD-M & Twelve Data with normalization, quota guard, and quality states | **COMPLETE** | **RETAINED** |
| **Historical Data Catalog (JSON)** | `scripts/{collect_full_market_history,collect_extended_crypto_history}.mjs` | SHA-256 verified | `extended_crypto_19_dataset_v2.json` (`304,304` candles) is ~49MB JSON; slow to parse/filter by symbol/date in Python | **PARTIAL** | **IMPROVE** (add Parquet/PyArrow catalog in `services/research`, keeping JSON immutable) |
| **Market Intelligence & Regime** | `packages/core/src/{market-structure,regime-engine-v2,multi-timeframe,cross-market}.ts` | `regime-engine-v2.spec.ts`, `regime-mtf.spec.ts`, `cross-market.spec.ts` | Causal 4D `regime-v2`, BOS/CHoCH, sweeps, MTF sync | **COMPLETE** | **RETAINED** |
| **Canonical Event & Deduplication** | `packages/core/src/{market-events,event-deduplication,reentry-policy}.ts` | `signal-integrity.spec.ts` | `evt-v1`, `sig-id-v1`, `InMemoryEventDeduplicationStore`, re-entry cooldowns | **COMPLETE** | **RETAINED** |
| **Trade Outcome Simulator** | `packages/core/src/trade-outcome.ts` (`outcome-v3`), `shadow-tracker.ts` | `risk-outcome-portfolio.spec.ts`, `shadow-lifecycle.spec.ts` | LTF collision, `AMBIGUOUS_INTRABAR`, gap fills, partial exits, MAE/MFE | **COMPLETE** | **RETAINED** |
| **Portfolio Accounting & Risk Protections** | `packages/core/src/{risk-engine,portfolio-accounting}.ts` | `risk-outcome-portfolio.spec.ts` | 5 sizing modes, concurrency/cluster caps, chronological equity; **missing consecutive-loss cooldown protection** | **PARTIAL** | **IMPROVE** (add optional `cooldownAfterConsecutiveLosses` in `portfolio-accounting.ts`) |
| **Vectorized Research Pre-Screener** | None (all sweeps run bar-by-bar in JS/Python, taking 3–15 min on 304k candles) | None | No fast NumPy/Pandas pre-screener for preliminary hypothesis filtering | **MISSING** | **IMPROVE** (add `screener.py` using existing `numpy`/`pandas`) |
| **Validation & Statistical Dependence** | `packages/core/src/{rolling-walk-forward,dependence-analysis,qualification-engine}.ts`, `services/research/signal_engine_research/validation.py` | `robustness-validation.spec.ts`, `test_strategy_validation.py` | TS has `N_eff` & block bootstrap; Python `validation.py` lacks `N_eff` & block bootstrap parity | **PARTIAL** | **IMPROVE** (add `compute_dependence_stats` to `validation.py`) |
| **Telegram Notifications** | `apps/worker/src/{telegram,format}.ts` | `operational.spec.ts` | Outbox dedupe, HTML escape, secret redaction, rate-limit backoff, test-chat isolation | **COMPLETE** | **RETAINED** |
| **AI Intelligence (DeepSeek)** | `packages/core/src/{deepseek-research,ai-engine,news-intelligence}.ts` | `deepseek-research.spec.ts`, `intelligence.spec.ts` | Schema-validated, prompt-versioned, cost-tracked, deterministic fallback | **COMPLETE** | **RETAINED** |
| **Read-Only APIs & Database** | `apps/api/src/research.controller.ts`, `packages/database/src/{schema,*-repository}.ts` | `research.controller.spec.ts`, `system-repository.spec.ts` | 50+ read-only routes, migrations `0001..0019` applied to staging | **COMPLETE** | **RETAINED** |
| **Execution / Wallet / Copy-Trading** | None (`tradingExecution=false`) | `operational-security.spec.ts` | Explicitly excluded by Signal Engine product boundaries | **IRRELEVANT** | **NOT_REQUIRED** |
