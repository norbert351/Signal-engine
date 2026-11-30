# 04. Historical Evidence and Statistical Reliability Audit

**Status:** PASS WITH REMEDIATIONS (degradation sample floor `< 30` and `NEVER_QUALIFIED` conflation)

## 1. Statistical Calculations Reviewed

| Metric / Module | Location | Assessment |
|---|---|---|
| Expectancy, PF, Win Rate (`evaluateStrategyRegimeCompatibility`) | `nextgen-strategy-intelligence.ts` | Computes mean net R, grossWin / grossLoss PF, win rate, and normal-approx 95% CI (`mean ± 1.96 * se`). Uses `minRequiredTrades = 15` per regime bucket. **Limitation:** Normal CI assumes approximate independence; correlated trades within a regime can narrow SE artificially unless clustered. |
| Qualification & Cluster CI / Effective Sample (`nEff`) / Bonferroni | `qualification-engine.ts`, `validation_results.json`, `track_b_swing_results.json` | Properly computes `clusters`, `nEff`, `clusterCi95`, `pValue`, and `bonferroniAlpha` (`0.00625` for 8 SQ variants, `0.004167` for 12 Track B variants). All 14 strategies remain `qualified: false`. |
| Calibration (`evaluateProbabilityCalibration`, `detectCalibrationDrift`) | `signal-quality-engine.ts`, `nextgen-signal-portfolio-intel.ts` | Preserves `minRequiredSamples = 30` (`INSUFFICIENT CALIBRATION EVIDENCE` guard), Brier score, baseline Brier, log loss, and 5-bin ECE. **Limitation:** `n = 30` is a minimal floor (~6 obs/bin); `n >= 100` is required for low-variance bin reliability. |
| Feature Diagnostics (`evaluateSignalFeatureDiagnostics`) | `nextgen-signal-portfolio-intel.ts` | Computes Pearson correlation with `netReturnR`, top-half vs bottom-half mean R, filter lift (`accepted - rejected`), and redundant pairs (`|corr| >= 0.85`). **Limitation:** Correlation alone does not prove OOS predictive power; callers must pass OOS/walk-forward samples only. |
| Degradation (`detectStrategyDegradation`, `run_nextgen_continuous_validation.py`) | `nextgen-continuous-validation.ts`, `scripts/run_nextgen_continuous_validation.py` | **Defect:** `v1` used `n < 20` (TS) and `oosTrades < 15` (Python) instead of `30`, ignored `qualified = false` (`NEVER_QUALIFIED`), and mixed full-sample DD/PF with OOS expectancy. |

## 2. Regime Compatibility Threshold (`< 15` trades)

- Retained `minRequiredTrades = 15` for per-regime compatibility slicing (`evaluateStrategyRegimeCompatibility`), while explicitly noting that per-regime compatibility **cannot establish overall strategy profitability** and does **not** override the `oosTrades >= 30` / `totalTrades >= 100` qualification gates.
