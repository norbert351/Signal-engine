# Research Evidence Integrity Audit Report

**Date:** 2026-11-19  
**Branch:** `feat/research-integrity-audit` (from `84b4652`)  
**Scope:** Stage 4 — Audit of reproducibility, provenance, dataset immutability, OOS isolation, trade overlap, and promotion gate integrity

---

## 1. Executive Summary

Auditing the Phase 8 research evidence pipeline (`services/research/signal_engine_research/`, `packages/core/src/promotion-gate.ts`, `packages/database/drizzle/0013_research_validation_framework.sql`, and live `signal_engine_staging` records) confirmed that **mandatory promotion gates remain strict blocking conditions** and **OOS data is isolated from parameter grid evaluation**, but uncovered **five concrete reproducibility and provenance gaps** that prevent exact bit-for-bit reproduction of stored staging decisions from database records alone.

---

## 2. Audit Findings Matrix

| Audit Dimension | Status | Findings & Evidence |
|---|---|---|
| **Dataset Immutability** | **GAP FOUND** | `compute_dataset_version` (`data_integrity.py:67-82`) hashes only `symbol|timeframe|len(ordered)|first.timestamp:first.close|last.timestamp:last.close`. Intermediate candle edits/gaps do not alter the hash. Furthermore, staging `market_candles` is live/mutable (continuously appended by `ingestion` worker), and `research_validation_runs` does not store per-dataset `startTime`/`endTime` bounds. |
| **Strategy Versioning** | **PASS (Partial)** | `research_hypotheses` stores `implementation_version` (`1.0.0`) and `strategy_key`, and `strategy_configs` enforces SHA-256 `parameterHash` uniqueness. However, `implementation_version` is a manual string in `hypotheses.py`, not linked to a git commit SHA or AST hash. |
| **Cost Model Versioning** | **PASS** | `COST_MODEL_VERSION = "costs-v1"` (`models.py:6`) is recorded in `research_validation_runs.cost_model_version` and `research_promotion_decisions.cost_model_version`, and `apps/worker/src/backtests.ts:44-57` rejects any mismatch. |
| **Experiment Provenance** | **GAP FOUND** | `research_validation_runs` omits `breakdowns` (`byInstrument`, `byTimeframe`, `byRegime`) and truncates `walk_forward_results` to `20` folds when persisted (`EMP-DAY-1` had `32` folds, `CTB-SR-PIN-ENGULF` had `48`, `WADE-SWEEP-BMS` had `48`). Thus `walkForwardPositiveRatio` (`0.46875`, `0.3125`, `0.416667`) in `research_promotion_decisions` cannot be recomputed from `research_validation_runs` alone. |
| **OOS Isolation** | **PASS** | `chronological_split` (`backtest.py:412-422`) enforces a strict 60% / 20% / 20% chronological split. `evaluate_parameter_sensitivity` (`validation.py:46-54`) filters setups strictly to `train_ts` before calling `simulate(train_bars, ...)`, never touching validation or OOS bars. |
| **Reproducibility** | **GAP FOUND** | Re-running `validate_hypothesis` against staging `market_candles` ~6.5 hours after `2026-11-19T01:45:44Z` drifted: `CTB-SR-PIN-ENGULF` changed from `828` to `830` trades (`wf` `14/48 = 0.2917` vs `0.3125`), and `WADE-SWEEP-BMS` changed from `226` to `227` trades. `EMP-DAY-1` stayed at `215` trades (`15/32 = 0.46875`). |
| **Trade Overlap** | **GAP FOUND** | `simulate()` (`backtest.py:84-88`) prevents overlapping trades within a single `(symbol, timeframe)` via `next_available_index`. However, `validate_hypothesis` (`validation.py:136`) pools trades across `15m`, `1h`, and `4h` on the **same symbol** and across correlated crypto pairs (`BTC`, `ETH`, `BNB`, `SOL`) without deduplication. |
| **Effective Sample Size** | **GAP FOUND** | Promotion thresholds (`minTotalTrades=100`, `minOosTrades=30`) count raw pooled trades across 8–12 `(symbol, timeframe)` series. Cross-timeframe overlap and cross-asset correlation mean effective independent sample size $N_{\text{eff}}$ is materially lower than raw trade count (e.g., `EMP-DAY-1` has `56` OOS trades across 8 series, averaging only `7` OOS trades per series). |
| **Promotion Threshold Consistency** | **PASS (with Scoring Caveat)** | Thresholds in `DEFAULT_PROMOTION_THRESHOLDS` (`promotion-gate.ts:27-35`) match `validation.py:201-214` (`minTotalTrades=100`, `minOosTrades=30`, `minOosNetExpectancy > 0`, `minOosProfitFactor >= 1.15`, `minOverallProfitFactor >= 1.0`, `maxDrawdown <= 0.20`, `minWalkForwardPositiveRatio >= 0.50`). |

---

## 3. Scoring System vs. Mandatory Gate Behavior

In `packages/core/src/promotion-gate.ts` (lines 254–267):

```ts
// Composite score formula (0..100):
const pfScore = Math.min(35, Math.max(0, (evidence.oosProfitFactor - 0.5) * 25));
const expScore = evidence.oosNetExpectancy > 0 ? Math.min(25, evidence.oosNetExpectancy * 5000) : 0;
const ddScore = Math.max(0, 20 * (1 - Math.min(1, evidence.maxDrawdown / 0.4)));
const wfScore = wfRatio !== null ? wfRatio * 20 : 0;
const compositeScore = Number((pfScore + expScore + ddScore + wfScore).toFixed(2));
```

### Can a Failing Candidate Receive a High Composite Score?
**Yes — observed directly in staging.** `EMP-DAY-1` received **`compositeScore = 69.38`** despite failing two mandatory gates (`max_drawdown: 0.4973 vs <= 0.20` and `walk_forward_consistency: 0.47 vs >= 0.50`), posting a `-11.18%` overall net return, `-0.000747` conservative-cost expectancy, and `1/4` symbol profitability. Because `pfScore + expScore` (`60` of `100` points) depends exclusively on OOS PF and OOS expectancy, a lucky 56-trade OOS window maxed out `35 + 25 = 60` points.

### Do Mandatory Failures Remain Blocking Conditions?
**Yes — verified in code and staging DB.**
1. `ResearchPromotionGateService.evaluate` (`promotion-gate.ts:254-260`) requires `checks.every((c) => c.passed)` for `RESEARCH_PASS`. Any failed mandatory check forces `decision = "FAILED"` and `promotionState = "FAILED"`.
2. `ResearchPromotionGateService.rankCandidates` (`promotion-gate.ts:333-343`) and `GET /api/v1/research/promotion/rankings` (`research.controller.ts:238-245`) sort strictly by tier (`RESEARCH_PASS` = 0, `INSUFFICIENT_SAMPLE` = 1, `FAILED` = 2) before `compositeScore`.
3. `autoActivateAllowed` is hardcoded to `false` (`promotion-gate.ts:86`).

---

## 4. Recommended Integrity Hardening (For Next Engineering Cycle)

1. Persist full `datasetReports` (per-symbol/timeframe `startTime`, `endTime`, `candleCount`, and full-series SHA-256) and `breakdowns` + un-truncated `walkForwardResults` inside `research_validation_runs`.
2. Compute and enforce `effectiveSampleSize` (deduplicating concurrent same-symbol/cross-timeframe positions) alongside raw trade count.
3. Bound `compositeScore` when `overallProfitFactor < 1.05` or `conservativeNetExpectancy <= 0` so OOS spikes cannot score `~70/100` on fragile strategies.
