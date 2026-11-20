# Strategy Specialization & Market Regime Research — Final Report

**Date:** 2026-11-20  
**Branch:** `feat/strategy-specialization-regime-research` (from `feat/signal-risk-and-strategy-recovery` at `6fa067b`)  
**Frozen Dataset:** `full_crypto_19_dataset.json` (`81,719` candles, `19` crypto symbols, SHA-256 `bb96721fc06e6b51cd21da3c08ecaffd69cf6edac9b742efb1a6341b65719d45`)

---

## 1. Executive Summary & Core Findings

1. **Exact Baseline Reproduction:** Reproduced all 6 strategies from `6fa067b` (`ema-trend-pullback`: `773` trades, `PF 0.8806`, `DD 75.41%`, `OOS PF 1.8347`; `1h`: `436` trades, `PF 1.1805`, `OOS PF 2.2895`, `DD 36.10%`; `4h`: `337` trades, `PF 0.5361`, `DD 67.64%`; `range-breakout-retest`: `89` trades, `PF 1.0089`, `DD 26.29%`).
2. **EMA OOS Integrity Audit:** `0` crossing event keys between Train/Val and OOS; `ema-1h` OOS (`88` trades, `2026-11-09`–`2026-11-18`) is distributed across `16/19` symbols and survives `10/20/30/50 bps` (`PF 2.3929 / 2.2895 / 2.1708 / 1.9374`). However, `ema-1h` Train (`261` trades) had `PF 0.9736` (`DD 36.10%`), and OOS itself has `Max DD 21.37%` (`> 20%`), demonstrating strong period/regime dependence.
3. **Causal Market Regime Engine v2 ([regime-engine-v2.ts](file:///home/deploy/Signal-engine/packages/core/src/regime-engine-v2.ts)):** Implemented non-mutually-exclusive 4-dimensional causal classification (`RegimeTrendState`, `RegimeVolatilityState`, `RegimeStructureState`, `RegimeParticipationState`) with strict `closeTime <= evaluationTimestamp` enforcement and `analyzeRegimeSeriesStability()`.
4. **Timeframe Specialization (`1h` vs `4h`):**
   - `ema-trend-pullback` `4h` (`337` trades, `PF 0.5361`, `OOS PF 0.8215`) is **DEGRADED** across all regimes and directions.
   - `ema-trend-pullback` `1h` (`436` trades, `PF 1.1805`) exhibits strong directional and volatility asymmetry (`SHORT PF 1.5928` vs `LONG PF 0.4614`; `LOW` vol `PF 1.6771`, `DD 8.37%` vs `HIGH` vol `PF 0.5768`), but no preregistered variant passes all promotion gates (`Max DD <= 20%` and `OOS >= 30`).
5. **Causal MTF Alignment & Regime Transitions:**
   - Causal MTF alignment (`1h` aligned with `4h`/`1d`) reduces trade count by `27%–56%` without improving PF (`1.0999–1.1685` vs `1.1805`).
   - Requiring a `STABLE` regime (no transition in 3 bars) cuts `Max DD` to `19.93%` but reduces `OOS` trades to `29` (`INSUFFICIENT_SAMPLE`).
6. **Range Breakout Retest:** Remains **`INSUFFICIENT_SAMPLE`** (`89 < 100` total, `18 < 30` OOS).

---

## 2. Database, API & Research Deliverables

- **Migration `0018` ([0018_regime_research_and_specialization.sql](file:///home/deploy/Signal-engine/packages/database/drizzle/0018_regime_research_and_specialization.sql)):** Added `market_regime_transitions`, `strategy_regime_evaluations`, `specialization_experiments`, `specialization_experiment_results` (applied to `signal_engine_staging`), plus [regime-repository.ts](file:///home/deploy/Signal-engine/packages/database/src/regime-repository.ts).
- **Read-Only API ([research.controller.ts](file:///home/deploy/Signal-engine/apps/api/src/research.controller.ts)):** Added 11 read-only `/api/v1/research/*` routes (`regime-summary`, `regime-history`, `regime-transitions`, `regime-performance`, `ema-timeframe-comparison`, `ema-directional-analysis`, `ema-regime-analysis`, `strategy-regime-comparison`, `mtf-regime-alignment`, `specialization-experiments`, `regime-shadow-summary`).
- **Reports Delivered:** All 13 stage reports + this final report in `docs/`.

---

## 3. Evidence Status & Safety Invariants

| Evidence Label | Status |
|---|---|
| `IMPLEMENTED` | `regime-engine-v2.ts`, `schema.ts` + migration `0018`, `regime-repository.ts`, 11 read-only API routes, `run_regime_and_specialization_research.mjs` |
| `TESTED` | `pnpm typecheck` (`8/8`), `pnpm build` (`5/5`), `pnpm test --concurrency=2` (`8/8` turbo tasks: `core` `17` files / `97` tests, `api` `4` files / `23` tests, `worker` `3` files / `35` tests, `market-data` passed); `@signal-engine/database` integration tests against `se-pg-test`: `13 passed` (`0` skipped) |
| `OPERATIONALLY_VERIFIED` | Migration `0018` applied to `signal_engine_staging`; staging DB invariants verified (`0/6` strategies enabled/approved, `TONUSDT` disabled/unavailable, `37` existing shadow evaluations preserved) |
| `HISTORICALLY_VALIDATED` | Full 81,719-candle replay (`run_regime_and_specialization_research.mjs`) across `10/20/30/50 bps` |
| `SHADOW_OBSERVED` | `37` staging shadow evaluations preserved |
| `STATISTICALLY_VALIDATED` | `0/6` strategies and `0` specialization variants passed all promotion gates |
| `QUALIFIED_FOR_REVIEW` | `0` |
| `APPROVED` | `0` |

- **Safety Invariants:** `tradingExecution=false`, `0/6` strategies enabled or approved, all new variants disabled/unapproved, `TONUSDT` `enabled=false, available=false`, `actualUserAccountExposureKnown=false`, `0` production changes, `0` Telegram messages, `0` Twelve Data credits spent, `main` untouched.
