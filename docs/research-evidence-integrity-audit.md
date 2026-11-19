# Research Evidence Integrity Audit (Stage 4)

**Date:** 2026-11-19  
**Scope:** Reproducibility, provenance, dataset immutability, OOS isolation, sample size, and promotion gate scoring across `services/research`, `packages/core`, `packages/database`, and live staging records.

---

## 1. Audit Summary Matrix

| Audit Dimension | Status | Finding |
|---|---|---|
| **Dataset Immutability** | **PARTIAL / GAP** | `market_candles` is a live rolling ingestion table; `research_validation_runs` stores `datasetVersion` (`7f23515ea24e2c5a`) without `start_time`, `end_time`, or snapshot manifest. `compute_dataset_version()` hashes only `symbol\|timeframe\|len\|first\|last`, ignoring interior bars. |
| **Strategy Versioning** | **PASS** | `HYPOTHESIS_REGISTRY` pins `implementation_version` (`1.0.0`) and `strategy_configs` computes SHA-256 `parameter_hash`. |
| **Cost Model Versioning** | **PASS** | `costs-v1` is enforced (`COST_MODEL_VERSION = "costs-v1"`). `validateExplicitCosts()` and `validateEffectiveAssumptions()` reject missing or mutated cost fields. |
| **Experiment Provenance** | **PARTIAL / GAP** | `research_validation_runs` stores `overallMetrics`, `oosMetrics`, `costSensitivity`, `parameterSensitivity`, `baselineComparisons`, `failureReasons`, but drops `datasetReports` and `breakdowns` (by symbol/timeframe/regime), and truncates `walkForwardResults` to 20 of 32/48 folds. |
| **OOS Isolation** | **PARTIAL / GAP** | `evaluate_parameter_sensitivity()` strictly uses the 60% `train` split (`signal_time in train_ts`). However, the 20% `oos` tail is reused across repeated validation runs on the same rolling window, risking selection leakage if not frozen before optimization. |
| **Reproducibility** | **VERIFIED (WITH DRIFT)** | Re-running `validate_hypothesis()` on exported staging candles reproduced the exact algorithm and failure modes (`CTB` `830` vs `828` trades, `WADE` `227` vs `226`, `EMP` `215` vs `215` overall / `57` vs `56` OOS), with tiny differences solely due to ~6h of new candle ingestion shifting the rolling window. |
| **Trade Overlap & Effective Sample Size** | **GAP** | `simulate()` prevents overlapping trades *within* a single `(symbol, timeframe)` stream (`next_available_index`), but `validate_hypothesis()` pools trades across 4 correlated crypto perpetuals × 2–3 timeframes (8–12 concurrent streams) without cross-stream concurrency caps or effective-sample-size ($N_{\text{eff}}$) adjustment. |
| **Promotion Threshold Consistency** | **PARTIAL / GAP** | `DEFAULT_PROMOTION_THRESHOLDS` are consistently applied in `ResearchPromotionGateService.evaluate()`, **except** `crossSymbolConsistent` and `regimeConsistent` are recorded in `dimensions.robustness` (`false` for all 3 candidates) without blocking checks in `checks`. |
| **Scoring vs Mandatory Gates** | **PASS (BLOCKING) / WARNING (SCORE)** | Mandatory gates **do** block promotion (`FAILED` / `INSUFFICIENT_SAMPLE` cannot be overridden by score). However, `compositeScore` can reach `60–80/100` on a `FAILED` candidate (e.g., `EMP-DAY-1` scored `69.38` despite `49.73%` DD, `46.88%` WF, and `1/4` positive symbols) because `60/100` points come solely from OOS PF and OOS expectancy. |

---

## 2. Detailed Findings

### 2.1 Dataset Immutability & Reproducibility
- In `services/research/signal_engine_research/data_integrity.py` (lines 67–82), `compute_dataset_version()` computes `sha256(f"{symbol}|{timeframe}|{len(ordered)}|{first.timestamp}:{first.close}|{last.timestamp}:{last.close}")[:16]`. Interior candle edits or replacements with identical length and endpoints would produce the same hash.
- In `research_validation_runs`, `datasetVersion = "7f23515ea24e2c5a"` is stored without the candle snapshot or `(start_time, end_time)` cutoff. Because staging `market_candles` continues live ingestion (`2026-11-19T01:45Z` -> `07:45Z`), exact bit-for-bit reproduction requires persisting an immutable dataset manifest (`symbol`, `timeframe`, `startTime`, `endTime`, `candleCount`, full Merkle/row hash).

### 2.2 Walk-Forward & Breakdown Truncation in Persistence
- `validate_hypothesis()` produced `48` purged walk-forward folds for `CTB-SR-PIN-ENGULF` and `WADE-SWEEP-BMS` (4 symbols × 3 timeframes × 4 folds) and `32` folds for `EMP-DAY-1` (4 symbols × 2 timeframes × 4 folds).
- Staging `research_validation_runs.walk_forward_results` stored only `20` folds (`walkForwardResults.length === 20`), while `research_promotion_decisions.dimensions.robustness.walkForwardPositiveRatio` reflects the full `15/48` (`0.3125`), `15/32` (`0.46875`), and `20/48` (`0.4167`) counts.
- `breakdowns` (by instrument, timeframe, regime) and `datasetReports` are returned by `validate_hypothesis()` but not persisted in `research_validation_runs`.

### 2.3 Composite Score vs Mandatory Gates (`packages/core/src/promotion-gate.ts`)
`ResearchPromotionGateService.evaluate()` computes:
$$\text{compositeScore} = \min(35, \max(0, (\text{oosPF} - 0.5) \times 25)) + \min(25, \max(0, \text{oosExp} \times 5000)) + 20 \left(1 - \min\left(1, \frac{\text{maxDD}}{0.4}\right)\right) + 20 \cdot \text{wfRatio}$$

- **Mandatory gates remain blocking:** Line 254 requires `checks.every((c) => c.passed)` for `RESEARCH_PASS`. Neither `EMP-DAY-1` (`69.38`), `CTB-SR-PIN-ENGULF` (`38.86`), nor `WADE-SWEEP-BMS` (`38.14`) can pass while any blocking check fails.
- **Scoring distortion:** `EMP-DAY-1` scored `69.38` (`35.00 + 25.00 + 0.00 + 9.38`) purely on `56` OOS trades (`oosPF = 2.0018`, `oosExp = 0.010766`), despite `49.73%` max drawdown, `1.009` overall PF, `46.88%` WF consistency, and `3/4` losing symbols.
- **Missing blocking checks:** `crossSymbolConsistent` and `regimeConsistent` are tracked in `dimensions.robustness` but are not in `checks`.

### 2.4 Trade Overlap & Effective Sample Size
- Within a single `(symbol, timeframe)` run, `simulate()` enforces sequential non-overlapping positions via `next_available_index`.
- Across the pooled portfolio (`all_net_trades`), `4` correlated crypto perpetuals × `2–3` timeframes run simultaneously. An event (e.g., a BTC/SOL volatility spike) can trigger concurrent `15m`, `1h`, and `4h` trades across multiple symbols, inflating nominal trade count ($N = 226$) relative to independent effective observations ($N_{\text{eff}}$).
