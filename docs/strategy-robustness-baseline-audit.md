# Strategy Robustness, Extended Historical Validation & Forward Shadow Qualification — Baseline Audit (Stage 0)

**Date:** 2026-11-20  
**Branch:** `feat/strategy-robustness-forward-validation` (branched from `feat/strategy-specialization-regime-research` at `3ed5f2d`)  
**Parent Commits:** `3ed5f2d` (`feat/strategy-specialization-regime-research`), `6fa067b` (`feat/signal-risk-and-strategy-recovery`), `9d50862` (`feat/signal-generation-integrity`)

---

## 1. Frozen Dataset Coverage Gap Identified

Auditing `full_crypto_19_dataset.json` (`81,719` candles, SHA-256 `bb96721fc06e6b51cd21da3c08ecaffd69cf6edac9b742efb1a6341b65719d45`) revealed a critical coverage limitation:
- `1h`: `1,499` bars/symbol (`2026-09-18` to `2026-11-20`, ~62 days)
- `4h`: `999` bars/symbol (`2026-06-06` to `2026-11-20`, ~167 days)
- `1d`: `304` bars/symbol (`2026-01-20` to `2026-11-19`, ~304 days)
- `15m`: `1,499` bars/symbol (`2026-11-04` to `2026-11-20`, ~15.6 days)

Because `1h` only spanned `62` days, the `ema-1h` OOS partition (`20%` = `88` trades) covered only `9` calendar days (`2026-11-09`–`2026-11-18`) and could not support `180d/30d/30d` rolling walk-forward validation.

---

## 2. Existing Infrastructure Verified

- **Core:** `detectMarketRegimeV2()` (`regime-v2`), `simulateTradeOutcome()` (`outcome-v3`), `COST_MODELS`, `computeInitialRisk()` / `computePositionSizing()` (`risk-engine-v1`), `simulateChronologicalPortfolio()`, `evaluateStrategyWithIntegrity()`, `InMemoryEventDeduplicationStore`, `StrategyEvaluationRegistry`, `ResearchPromotionGateService`.
- **Missing Components to Build in This Milestone:**
  1. Expanded 365-day (`1h`/`4h`/`1d`) historical crypto dataset via public Binance USD-M API (zero Twelve Data credits).
  2. Reusable rolling walk-forward engine with expanding/rolling windows, purging, and embargo (`rolling-walk-forward.ts`).
  3. Dependence-aware statistical validation module (`dependence-analysis.ts`) computing cluster-adjusted effective sample size (`N_eff`), block bootstrap CIs, and multiple-testing controls.
  4. Parameter stability & overfitting neighborhood evaluator.
  5. Extended qualification engine (`INSUFFICIENT_DATA`, `INSUFFICIENT_SAMPLE`, `FAILED`, `DEGRADED`, `INCONCLUSIVE`, `RESEARCH_CANDIDATE`, `FORWARD_SHADOW_OBSERVATION`, `QUALIFIED_FOR_REVIEW`, `APPROVED`).
  6. Migration `0019` + read-only `/api/v1/research/*` robustness endpoints.
