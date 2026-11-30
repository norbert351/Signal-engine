# Phase 3: Signal Quality, Calibration & Rejection Engine

**Module:** [signal-quality-engine.ts](file:///home/deploy/Signal-engine/packages/core/src/signal-quality-engine.ts)  
**Tests:** [signal-quality-programme.spec.ts](file:///home/deploy/Signal-engine/packages/core/src/signal-quality-programme.spec.ts)

## 1. Deterministic 13-Component Scoring
`computeSignalQualityScore()` combines `dataQuality`, `regimeCompatibility`, `htfAlignment`, `structureConfirmation`, `entryLocation`, `momentum`, `volatility`, `srContext`, `riskReward`, `stopDistance`, `expectedCostDrag`, `portfolioCorrelation`, and `recentStrategyReliability` using frozen train-derived weights (`sq-weights-v1-train-frozen`), producing a reproducible `snapshotHash`.

## 2. Probability Calibration
`evaluateProbabilityCalibration()` separates `setupQualityScore` from calibrated probability:
- Requires `sampleSize >= 30`; otherwise returns **`INSUFFICIENT CALIBRATION EVIDENCE`** with `null` probability metrics (never invents probabilities).
- Computes **Brier score**, **Baseline Brier score**, **Log loss**, **ECE**, **Wilson 95% CI**, and **5-bin reliability diagrams**.

## 3. 14-Code Signal Rejection Engine
`evaluateSignalRejections()` enforces and records all 14 standardized rejection codes (`STALE_MARKET_DATA`, `INCOMPLETE_CANDLE`, `INVALID_OHLC`, `MISSING_HIGHER_TIMEFRAME`, `REGIME_MISMATCH`, `INSUFFICIENT_STRUCTURE_CONFIRMATION`, `POOR_ENTRY_LOCATION`, `INVALID_STOP_DISTANCE`, `UNACCEPTABLE_RISK_REWARD`, `COST_DRAG_TOO_HIGH`, `PORTFOLIO_CAPACITY_REACHED`, `CORRELATED_EXPOSURE_LIMIT`, `STRATEGY_NOT_APPROVED`, `CONFIGURATION_HASH_MISMATCH`).
