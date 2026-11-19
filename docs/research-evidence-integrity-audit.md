# Research Evidence Integrity Audit

**Date:** 2026-11-19  
**Branch:** `feat/research-integrity-audit` (starting commit `84b4652`)  
**Scope:** Reproducibility, dataset immutability, versioning, OOS isolation, trade overlap, effective sample size, and promotion gate consistency across [data_integrity.py](file:///home/deploy/Signal-engine/services/research/signal_engine_research/data_integrity.py), [backtest.py](file:///home/deploy/Signal-engine/services/research/signal_engine_research/backtest.py), [validation.py](file:///home/deploy/Signal-engine/services/research/signal_engine_research/validation.py), [promotion-gate.ts](file:///home/deploy/Signal-engine/packages/core/src/promotion-gate.ts), and [research-repository.ts](file:///home/deploy/Signal-engine/packages/database/src/research-repository.ts).

---

## 1. Audit Findings Summary

| Audit Dimension | Status | Finding |
|---|---|---|
| **Dataset Immutability** | **GAP** | `market_candles` is continuously appended by live ingestion (`repeat-crypto-ingestion`); re-running validation ~8h later shifted `datasetVersion` from `7f23515ea24e2c5a` to `c4fdddee859adea7` and changed OOS PF of `WADE-SWEEP-BMS` from `1.1714` to `1.1424`. |
| **Dataset Hashing** | **GAP** | `compute_dataset_version()` hashes only `(symbol, timeframe, count, first_ts:first_close, last_ts:last_close)`, ignoring interior bars. Additionally, `research_validation_runs` stores only `datasetReports[0].datasetVersion` (`BNBUSDT 15m`) rather than a full 12-dataset manifest. |
| **Strategy Versioning** | **PASS (code) / PARTIAL (hash)** | `implementation_version` (`1.0.0`) is tracked in `research_hypotheses` and `research_promotion_decisions`, though `parameter_hash` is not persisted per validation run. |
| **Cost Model Versioning** | **PASS** | `COST_MODEL_VERSION = "costs-v1"` is enforced in both Python (`models.py`) and TypeScript (`backtests.ts`, `promotion-gate.ts`). |
| **Experiment Provenance** | **GAP** | `research_validation_runs.walk_forward_results` stored only `20` folds (`[:20]`), while `research_promotion_decisions` evaluated `48` folds (`CTB-SR-PIN-ENGULF`, `WADE-SWEEP-BMS`) and `32` folds (`EMP-DAY-1`). Thus `walkForwardPositiveRatio` (`0.3125`, `0.46875`, `0.4167`) cannot be reproduced from the DB row alone. |
| **OOS Isolation** | **GAP** | `chronological_split()` uses dynamic `60% / 20% / 20%` slices of current `market_candles`. Because the series grows every 5 minutes, the 80% OOS boundary drifts forward over time instead of remaining a frozen holdout. |
| **Reproducibility** | **CONDITIONAL** | Deterministic given an exported snapshot (`Decimal` math), but **not** reproducible from `market_candles` alone without a frozen snapshot artifact. |
| **Trade Overlap & Effective Sample Size** | **GAP** | `simulate()` prevents overlap within a single `(symbol, timeframe)` stream (`next_available_index = future_index + 1`), but `validate_hypothesis()` concatenates trades across `15m`, `1h`, and `4h` on the same symbol and across correlated crypto pairs (`BTC`, `ETH`, `BNB`, `SOL`). Raw `totalTrades` (`828`, `215`, `226`) overstates effective independent sample size $N_{\text{eff}}$. |
| **Promotion Threshold Consistency** | **PASS (gating) / GAP (scoring)** | Mandatory gates block `RESEARCH_PASS` accurately, but `compositeScore` (0..100) is computed without gating penalties—allowing `EMP-DAY-1` to score `69.38` despite `49.73%` drawdown, `-11.18%` net return, `1/4` symbol consistency, and `1`-variant `param_grid`. |

---

## 2. Detailed Evidence

### 2.1 Dataset Immutability & OOS Drift

In [data_integrity.py](file:///home/deploy/Signal-engine/services/research/signal_engine_research/data_integrity.py#L67-L82):
- `compute_dataset_version` hashes only `first` and `last` bars plus `len(ordered)`.
- Re-running `validate_hypothesis()` on `market_candles` exported at `2026-11-19 08:48Z` vs the stored staging run (`2026-11-19 ~01:44Z`):
  - `CTB-SR-PIN-ENGULF`: `828` → `830` trades; OOS PF `1.3841` → `1.3057`; WF positive ratio `0.3125` → `0.2708`.
  - `WADE-SWEEP-BMS`: `226` → `227` trades; OOS PF `1.1714` → `1.1424` (crossing below the `1.15` gate).
  - `EMP-DAY-1`: `215` → `215` trades; OOS PF `2.0018` → `1.7687`.

### 2.2 Composite Score vs. Mandatory Gates

In [promotion-gate.ts](file:///home/deploy/Signal-engine/packages/core/src/promotion-gate.ts#L246-L267):
- Mandatory checks (`dataset_integrity`, `reproducibility_metadata`, `total_sample_size`, `oos_sample_size`, `oos_net_expectancy`, `oos_profit_factor`, `overall_profit_factor`, `max_drawdown`, `parameter_stability`, `walk_forward_consistency`) **do** block `RESEARCH_PASS` (`checks.every((c) => c.passed)`).
- However, `compositeScore` is:
  ```ts
  const pfScore = Math.min(35, Math.max(0, (evidence.oosProfitFactor - 0.5) * 25));
  const expScore = evidence.oosNetExpectancy > 0 ? Math.min(25, evidence.oosNetExpectancy * 5000) : 0;
  const ddScore = Math.max(0, 20 * (1 - Math.min(1, evidence.maxDrawdown / 0.4)));
  const wfScore = wfRatio !== null ? wfRatio * 20 : 0;
  ```
- Because `pfScore` and `expScore` look solely at OOS (ignoring overall net return, cross-symbol consistency, and `param_grid` size), `EMP-DAY-1` received `69.38` despite failing `max_drawdown` (`0.4973 > 0.20`) and `walk_forward_consistency` (`0.47 < 0.50`).

### 2.3 Recommendations for Infrastructure Hardening (Pre-Optimization)

1. Persist full-series SHA-256 hashes (all bars) and a per-dataset manifest in `research_validation_runs`.
2. Store all walk-forward folds (do not truncate to `[:20]`).
3. Enforce `len(param_grid) >= 3` before `parameter_stability` can pass.
4. Freeze explicit `train_end` / `val_end` / `oos_start` / `oos_end` timestamps per experiment so OOS remains strictly untouched.
5. Report $N_{\text{eff}}$ alongside raw `totalTrades` (e.g., deduplicated/clustered by symbol-day or single-timeframe primary stream).
