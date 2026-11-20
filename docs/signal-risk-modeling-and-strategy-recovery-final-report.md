# Signal Risk Modeling, Trade Outcome Integrity & Strategy Recovery — Final Report

**Date:** 2026-11-20  
**Branch:** `feat/signal-risk-and-strategy-recovery` (from `feat/signal-generation-integrity` at `9d50862`)  
**Frozen Dataset:** `full_crypto_19_dataset.json` (`81,719` candles, `19` crypto symbols, SHA-256 `bb96721fc06e6b51cd21da3c08ecaffd69cf6edac9b742efb1a6341b65719d45`)

---

## 1. Executive Summary & Core Findings

1. **Trade Outcome Simulation Audit & Fix (`outcome-v3` & `shadow-lifecycle-v2`):**
   - Fixed a partial-exit `realizedR` bug in [shadow-tracker.ts](file:///home/deploy/Signal-engine/packages/core/src/shadow-tracker.ts) where `TP1 -> STOP_LOSS` / `TP1 -> EXPIRED` computed `realizedR` from `tp1FillPrice` instead of the blended partial return, and fixed open `TP1` remainders being marked `resolved: true`.
   - Implemented [trade-outcome.ts](file:///home/deploy/Signal-engine/packages/core/src/trade-outcome.ts) (`simulateTradeOutcome`, `outcome-v3`) with LONG/SHORT symmetry, LTF intrabar collision resolution, `AMBIGUOUS_INTRABAR` vs `CONSERVATIVE_STOP_FIRST`, `REALISTIC_OPEN` vs `CONSERVATIVE_CAP_TARGET` gap handling, per-leg cost accounting, and full MAE/MFE excursion tracking.
2. **Canonical Risk Engine & Cost Models (`risk-engine-v1` & `cost-model.ts`):**
   - Implemented [risk-engine.ts](file:///home/deploy/Signal-engine/packages/core/src/risk-engine.ts) (`computeInitialRisk`, `computePositionSizing` with 5 sizing modes, `evaluatePortfolioRiskLimits`, `buildAuditableRiskAssessment` with `configHash` and `actualUserAccountExposureKnown: false`).
   - Implemented [cost-model.ts](file:///home/deploy/Signal-engine/packages/core/src/cost-model.ts) with versioned cost scenarios (`cost-v0-zero` through `cost-v4-50bps` and `cost-v2-tiered` liquidity tiering + funding).
3. **Chronological Portfolio Accounting & Concurrency ([portfolio-accounting.ts](file:///home/deploy/Signal-engine/packages/core/src/portfolio-accounting.ts)):**
   - Rebuilt exit-chronological portfolio equity, drawdown duration/recovery attribution, and concurrency scenario testing (`unlimited`, `onePerSymbol`, `cap10`..`cap1`).
4. **Why `ema-trend-pullback` & All 6 Strategies Still Fail:**
   - Under corrected `outcome-v3` accounting, `ema-trend-pullback` (`773` trades) drops to `PF 0.9790` (`0 bps`), `PF 0.9163` (`10 bps`), and `PF 0.8806` (`20 bps`, `Max DD 75.41%`, `OOS PF 1.8347`).
   - Failure attribution shows `ema-trend-pullback` `1h` (`436` trades) achieves `PF 1.1805` (`OOS PF 2.2895`, `DD 36.10%`), while `4h` (`337` trades) collapses to `PF 0.5361`; `onePerSymbol` lifts PF to `1.0004` (`DD 56.52%`); `1.5R` single target lifts PF to `0.9393` (`DD 57.10%`). However, **no strategy or variant passes all promotion gates (`Max DD <= 20%`)**.
   - `range-breakout-retest` (`89` trades, `PF 1.0089` @ `20 bps`, `DD 26.29%`) remains `INSUFFICIENT_SAMPLE` (`< 100` trades).
5. **Container Parity/Knowledge Fixture Fix:**
   - Packaged `tests/parity/fixtures` and `knowledge-pack.json` into `services/research/tests/fixtures/` and updated `test_strategies.py` and `test_knowledge.py` with a local fallback so container `pytest` passes `59/59` with `0` skips and `0` errors.

---

## 2. Database, API & Research Deliverables

- **Migration `0017` ([0017_risk_modeling_and_trade_outcomes.sql](file:///home/deploy/Signal-engine/packages/database/drizzle/0017_risk_modeling_and_trade_outcomes.sql)):** Added `risk_model_versions`, `risk_assessments`, `hypothetical_positions`, `trade_excursions`, `portfolio_equity_snapshots`, `drawdown_events`, `strategy_risk_diagnostics` (applied to `signal_engine_staging`).
- **Read-Only API ([research.controller.ts](file:///home/deploy/Signal-engine/apps/api/src/research.controller.ts)):** Added 15 read-only `GET /api/v1/research/*` endpoints (`risk-summary`, `trade-outcomes`, `trade-excursions`, `stop-analysis`, `target-analysis`, `drawdown-attribution`, `portfolio-scenarios`, `concurrency-analysis`, `correlation-risk`, `cost-models`, `strategy-risk-comparison`, `ema-pullback-analysis`, `range-breakout-analysis`, `risk-experiments`, `risk-model-versions`).
- **Reports Created (`docs/`):** All 15 stage reports + this final report.

---

## 3. Evidence Status & Safety Invariants

| Evidence Label | Status |
|---|---|
| `IMPLEMENTED` | Core `trade-outcome.ts`, `cost-model.ts`, `risk-engine.ts`, `portfolio-accounting.ts`, `shadow-tracker.ts` fixes, `schema.ts` + migration `0017`, `risk-repository.ts`, 15 read-only API routes, `run_risk_and_strategy_recovery.mjs`, Python container fixture packaging |
| `TESTED` | `pnpm typecheck` (`8/8` tasks), `pnpm build` (`5/5` tasks), `pnpm test --concurrency=2` (`8/8` turbo tasks: `core` `16` files / `95` tests, `api` `4` files / `23` tests, `worker` `3` files / `35` tests, `market-data` passed, `database` skipped without `DATABASE_URL`); Python `pytest` in staging container image: `59 passed` |
| `OPERATIONALLY_VERIFIED` | Migration `0017` applied to `signal_engine_staging`; staging DB invariants verified (`0/6` strategies enabled/approved, `TONUSDT` disabled/unavailable, `37` existing shadow evaluations preserved); staging API `/api/v1/health` healthy (`tradingExecution: false`) |
| `HISTORICALLY_VALIDATED` | Full 81,719-candle replay (`run_risk_and_strategy_recovery.mjs`) across `0/10/20/30/50 bps` and `cost-v2-tiered` |
| `SHADOW_OBSERVED` | `37` staging shadow evaluations preserved |
| `STATISTICALLY_VALIDATED` | `0/6` strategies passed all promotion gates |
| `QUALIFIED_FOR_REVIEW` | `0/6` |
| `APPROVED` | `0/6` |

- **Safety Invariants:** `tradingExecution=false`, `0/6` strategies enabled or approved, `TONUSDT` `enabled=false, available=false`, `actualUserAccountExposureKnown=false`, `0` production changes, `0` Telegram messages, `0` Twelve Data credits spent, `main` untouched.
