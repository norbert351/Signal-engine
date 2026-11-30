# Module 3: Signal Quality, Calibration Drift & Hypothetical Portfolio Risk

**Date:** 2026-11-30  
**Module:** `packages/core/src/nextgen-signal-portfolio-intel.ts`  
**Extends:** `signal-quality-engine.ts`, `entry-exit-portfolio-risk.ts`  
**Status:** Implemented & Tested (`hypotheticalOnly: true`, `actualAccountExposureKnown: false`, `tradingExecution: false`)

## 1. Key Capabilities

- `evaluateSignalFeatureDiagnostics(samples)`:
  - Measures out-of-sample Pearson correlation of each signal-quality feature with `netReturnR` and top-half vs bottom-half expectancy spread.
  - Reports filter attribution (`acceptedWinRate`, `rejectedWinnerRate`, `filterNetLiftR`) and detects redundant feature pairs (`|corr| >= 0.85`).
- `detectCalibrationDrift({ validationObservations, oosObservations, minSamples })`:
  - Reuses `evaluateProbabilityCalibration()` and enforces the `INSUFFICIENT CALIBRATION EVIDENCE` guard when sample size `< minSamples` (default `30`).
  - Tracks Brier score drift and ECE drift between validation and OOS windows.
- `computeRollingReturnCorrelation(seriesA, seriesB, window)`:
  - Computes trailing Pearson correlation for cross-symbol / cross-strategy return series.
- `evaluateHypotheticalPortfolioAdvisory({ trades, activePositions, maxSameDirectionPct })`:
  - Reuses `evaluatePortfolioRiskAndConcentration()` and adds active directional, regime, strategy, and timeframe concentration warnings.
  - Explicitly locks `hypotheticalOnly: true` and `actualAccountExposureKnown: false`.
- `buildNextGenSignalIntelligence(...)`:
  - Combines Module 1 (`NextGenMarketConditionSnapshot`), Module 2 (`StrategySelectionIntelligence`), `SignalQualityReport`, and `HypotheticalPortfolioAdvisory` into a unified `NextGenSignalIntelligence` output.
