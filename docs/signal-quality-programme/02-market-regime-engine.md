# Phase 2A: Market Regime Intelligence Engine

**Module:** [regime-intelligence.ts](file:///home/deploy/Signal-engine/packages/core/src/regime-intelligence.ts)  
**Tests:** [signal-quality-programme.spec.ts](file:///home/deploy/Signal-engine/packages/core/src/signal-quality-programme.spec.ts)

## Canonical 10-Regime Taxonomy
`STRONG_UPTREND`, `STRONG_DOWNTREND`, `WEAK_UPTREND`, `WEAK_DOWNTREND`, `RANGE_BOUND`, `HIGH_VOLATILITY`, `LOW_VOLATILITY_COMPRESSION`, `VOLATILITY_EXPANSION`, `TREND_TRANSITION`, `UNCLASSIFIED`.

## Deterministic Features & Stability
- Computes `adx14`, `atr14`, `atrPct`, `relativeAtr` (`ATR14 / SMA(ATR14, 50)`), `emaSeparationPct`, `emaFastSlopePct`, `donchianWidthPct`, `realizedVolPct`, `momentumRoc10Pct`, and optional `htfAligned`.
- Applies **hysteresis (`minPersistenceBars = 2`)** to suppress single-bar regime whipsaws, tracking `switchCount` and `transitionDetected`.
- `evaluateRegimeFeatureUsefulness()` measures high-vs-low bucket forward absolute return separation independently per feature (`adx14`, `relativeAtr`, `donchianWidthPct`, `realizedVolPct`). AI never assigns regimes.
