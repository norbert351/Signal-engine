# Risk Modeling, Trade Outcome Integrity & Strategy Recovery — Baseline Audit (Stage 0)

**Date:** 2026-11-20  
**Branch:** `feat/signal-risk-and-strategy-recovery` (branched from `feat/signal-generation-integrity` at `9d50862`)  
**Parent Milestone:** `feat/signal-generation-integrity` (`9d50862`), parent `feat/signal-quality-optimization` (`e911562`)  
**Frozen Dataset:** `full_crypto_19_dataset.json` (`81,719` candles, `19` crypto symbols, SHA-256 `bb96721fc06e6b51cd21da3c08ecaffd69cf6edac9b742efb1a6341b65719d45`)

---

## 1. Repository & Staging State at Audit Time

- **Git state:** Clean working tree on `feat/signal-risk-and-strategy-recovery` created from `9d50862`.
- **Staging API (`http://127.0.0.1:4401/api/v1/health`):** `status=ok`, `database=ok`, `tradingExecution=false`.
- **Staging DB (`signal_engine_staging`):**
  - `strategy_configs`: all `6` strategies have `enabled=false, approved=false`.
  - `instruments`: `TONUSDT` has `enabled=false, available=false`; `24` other instruments (`19` crypto + `5` forex/metals) enabled and available.
  - `shadow_signal_evaluations`: `37` existing records preserved.
- **Safety:** `main` untouched, production containers untouched, `0` Twelve Data credits spent.

---

## 2. Existing Implementation Inventory

| Area | Primary Files | Current Capabilities |
|---|---|---|
| **Canonical Events & Signal Identity** | [market-events.ts](file:///home/deploy/Signal-engine/packages/core/src/market-events.ts), [event-deduplication.ts](file:///home/deploy/Signal-engine/packages/core/src/event-deduplication.ts), [reentry-policy.ts](file:///home/deploy/Signal-engine/packages/core/src/reentry-policy.ts) | Deterministic `evt-v1` and `sig-id-v1` keys, `InMemoryEventDeduplicationStore`, re-entry cooldowns, MTF causal checks (`verifyMtfCausalIntegrity`). |
| **Strategy Pipeline & Registry** | [strategies.ts](file:///home/deploy/Signal-engine/packages/core/src/strategies.ts), [signal-pipeline.ts](file:///home/deploy/Signal-engine/packages/core/src/signal-pipeline.ts), [strategy-registry.ts](file:///home/deploy/Signal-engine/packages/core/src/strategy-registry.ts) | 6 deterministic strategies, 10-stage `evaluateStrategyWithIntegrity()`, `StrategyEvaluationRegistry` blocking unapproved publishing. |
| **Trade Outcome Simulation (TS)** | [shadow-tracker.ts](file:///home/deploy/Signal-engine/packages/core/src/shadow-tracker.ts), [shadow-accounting.ts](file:///home/deploy/Signal-engine/packages/core/src/shadow-accounting.ts) | `evaluateShadowLifecycle()` (`shadow-lifecycle-v2`) with LTF intrabar resolution, `AMBIGUOUS_INTRABAR`, gap fill at `bar.open`, partial TP1/TP2 blending, `computeShadowPerformance()`, `reconcileShadowEvaluations()`. |
| **Trade Outcome Simulation (Python)** | [backtest.py](file:///home/deploy/Signal-engine/services/research/signal_engine_research/backtest.py), [validation.py](file:///home/deploy/Signal-engine/services/research/signal_engine_research/validation.py) | `simulate()` (`2.0.0-portfolio-integrity`) with next-bar open / limit touch, partial targets, `CostModel`, `chronological_split()`, `purged_walk_forward()`. |
| **Risk Validation** | [risk.ts](file:///home/deploy/Signal-engine/packages/core/src/risk.ts) | `validateRisk()` and `assessSignalRisk()` computing gross/costed R:R, stop distance %, estimated round-trip cost %, and advisory warnings (`actualUserAccountExposureKnown: false`). |
| **Worker & Shadow Cycle** | [scanner.ts](file:///home/deploy/Signal-engine/apps/worker/src/scanner.ts), [backtests.ts](file:///home/deploy/Signal-engine/apps/worker/src/backtests.ts), [paper-math.ts](file:///home/deploy/Signal-engine/apps/worker/src/paper-math.ts) | `runShadowEvaluationCycle()` persists canonical events, signals, rejections, and shadow evaluations; `processBacktests()` delegates to Python research service. |
| **Database & Migrations** | [schema.ts](file:///home/deploy/Signal-engine/packages/database/src/schema.ts), `packages/database/drizzle/0001..0016` | PostgreSQL + Drizzle schema including `market_events`, `strategy_signals`, `shadow_signal_evaluations`, `shadow_signal_transitions`, `research_hypotheses`, `research_validation_runs`. |
| **Research API & Job Runner** | [research.controller.ts](file:///home/deploy/Signal-engine/apps/api/src/research.controller.ts), [job_runner.py](file:///home/deploy/Signal-engine/services/research/signal_engine_research/job_runner.py) | Read-only `/api/v1/research/*` endpoints; detached, resource-monitored, hash-verified Python job runner. |

---

## 3. Existing Defects & Gaps Identified

1. **Partial-Exit Outcome Defects in `shadow-tracker.ts`:**
   - When `TP1` hits and remaining position is stopped out (`stopHit` after `tp1HitTime !== null`) or expires (`bar.closeTime > expiresAt` after `tp1HitTime !== null`), `buildOutcome()` receives `exitPrice: tp1FillPrice` and `status: "TARGET_1_HIT"`, while `overrideGrossPct` is `blendedGross`. However, `buildOutcome()` still computes `realizedR` from `params.exitPrice` (`tp1FillPrice`) rather than from `blendedGross` / `riskPct`. Thus `realizedR` can be positive even when the blended trade net outcome is negative or near zero.
   - When `closed` candles end while `tp1HitTime !== null` and `TP2`/`SL` have not been hit (lines 479–496), `evaluateShadowLifecycle()` returns `resolved: true` and `overrideGrossPct: undefined`, treating 100% of the trade as closed at `tp1FillPrice` even though `1 - tp1Alloc` remains open!
   - `evaluateShadowLifecycle()` subtracts a flat `costPct = roundTripCostBps / 100` without separating entry/exit fees, spread, slippage, funding costs, or partial-exit leg costs.
   - `evaluateShadowLifecycle()` does not record `timeToMae`, `timeToMfe`, `timeToFirstFavorable`, `timeToFirstAdverse`, or `maeR`/`mfeR` (only `maePct` and `mfePct` in price %).
2. **Un-sized & Non-Chronological Equity Accounting in `shadow-accounting.ts` & Replay Scripts:**
   - `computeShadowPerformance()` sorts by `evaluatedAt` (entry/signal time) rather than chronological exit/mark-to-market time, and compounds `equity *= 1 + net / 100` (100% notional per trade, ignoring stop distance and concurrent open exposure).
   - `run_canonical_event_replay.mjs` uses `const costR = (bpsCost * 2) / 10000 / 0.02` as a fixed 2%-stop approximation in some places, and computes drawdown from trade-order returns rather than chronological portfolio equity with open positions.
3. **Lack of Centralized Risk & Position Sizing Engine:**
   - `risk.ts` validates single-signal R:R and stop distance, but has no position sizing models (fixed notional, fixed % risk, volatility-adjusted, equal-risk, capped exposure), no portfolio risk limits (max concurrent positions, same-symbol cap, directional concentration, correlated cluster cap), and no versioned/hashed audit snapshots.
4. **Python Container Test Path Defect (`signal-engine-staging-research`):**
   - `services/research/Dockerfile` copies only `pyproject.toml`, `README.md`, `signal_engine_research`, and `tests` into `/app`. Inside the container, `Path(__file__).resolve().parents[3]` raises `IndexError` in older builds, and `tests/parity/fixtures` + `research/source-materials/knowledge-pack.json` are absent from `/app`, causing container-side fixture/knowledge tests to fail or skip.
5. **No MAE/MFE Excursion Distributions, Failure Attribution, or Controlled Recovery Research for EMA Pullback & Range Breakout Retest:**
   - Previous milestones established `0/6` qualified strategies under canonical deduplication, with `ema-trend-pullback` (`790` trades, `PF 1.1585`, `OOS PF 1.9885`, `Max DD 55.20%`) and `range-breakout-retest` (`92` trades, `PF 1.3153`, `Max DD 22.40%`) as the only positive-PF candidates, but did not diagnose *why* `ema-trend-pullback` has `55.20%` DD or whether outcome simulation, stop/target placement, concurrency, correlation, or regime sensitivity is responsible.

---

## 4. Unverified Assumptions

- Flat `10 bps` round-trip cost in TS shadow/replay scripts (no instrument-specific liquidity/spread/slippage/funding differentiation).
- Immediate market fill at `last.close` in `evaluateShadowLifecycle()` when `requireEntryTouch` is false, vs next-bar open in `backtest.py`.
- `50% / 50%` TP1/TP2 allocation without explicit stop-to-breakeven rules unless defined by strategy.
- Unknown actual user account balance, leverage, and open positions (`actualUserAccountExposureKnown=false`).

---

## 5. Current Data & Test Coverage

- **Dataset:** `full_crypto_19_dataset.json` (`81,719` candles across `19` crypto symbols and `15m`/`1h`/`4h`/`1d` timeframes; SHA-256 verified).
- **TypeScript Tests (`pnpm test --concurrency=2`):** `core` (15 files, 88 tests), `worker` (3 files, 35 tests), `api`, `market-data`, `database` (`13` DB integration tests skipped when `DATABASE_URL` is unset).
- **Python Tests (`services/research`):** `10` test files (`test_api.py`, `test_backtest.py`, `test_backtest_reliability.py`, `test_engine.py`, `test_indicators.py`, `test_job_runner.py`, `test_knowledge.py`, `test_portfolio_integrity.py`, `test_strategies.py`, `test_strategy_validation.py`). Host `.venv` lacks `pytest`; container `signal-engine-staging-research` runs `pytest` on the older image.
