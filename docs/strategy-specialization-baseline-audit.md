# Strategy Specialization & Market Regime Research — Baseline Audit (Stage 0)

**Date:** 2026-11-20  
**Branch:** `feat/strategy-specialization-regime-research` (branched from `feat/signal-risk-and-strategy-recovery` at `6fa067b`)  
**Parent Milestone:** `feat/signal-risk-and-strategy-recovery` (`6fa067b`), `feat/signal-generation-integrity` (`9d50862`)  
**Frozen Dataset:** `full_crypto_19_dataset.json` (`81,719` candles, `19` crypto symbols, SHA-256 `bb96721fc06e6b51cd21da3c08ecaffd69cf6edac9b742efb1a6341b65719d45`)

---

## 1. Existing Regime & MTF Implementation Audit

- **Regime Engine ([market-regime.ts](file:///home/deploy/Signal-engine/packages/core/src/market-regime.ts)):**
  - Currently implements `detectMarketRegime()` (`regime-v1`), returning a single mutually exclusive `MarketRegimeLabel` (`TRENDING_BULLISH`, `TRENDING_BEARISH`, `RANGING`, `CONSOLIDATING`, `VOLATILITY_EXPANSION`, `VOLATILITY_CONTRACTION`, `BREAKOUT`, `TRANSITIONING`, `UNCERTAIN`), a 3-level `volatilityState` (`EXPANSION`, `NORMAL`, `CONTRACTION`), and `directionalBias`.
  - **Limitations Identified:**
    1. **Mutually exclusive single label:** Collapses trend, volatility, and structure into one label (e.g., a `BREAKOUT` or `VOLATILITY_CONTRACTION` overwrites whether the underlying trend is `STRONG_UPTREND` vs `WEAK_DOWNTREND`).
    2. **No explicit 6-state trend / 5-state volatility / 5-state structure / 4-state market participation dimensions:** Cannot distinguish `STRONG_UPTREND` vs `WEAK_UPTREND`, `VERY_LOW` vs `EXTREME` volatility, `STRUCTURE_INVALIDATED`, or `BROAD_MARKET_ALIGNMENT` vs `MARKET_WIDE_STRESS`.
    3. **No regime transition history or stability diagnostics:** Does not measure regime duration, transition frequency, false transition rate, or multi-timeframe regime disagreement.
    4. **No regime-specific DB tables for transitions & specialization experiments:** `market_regime_observations` exists in [schema.ts](file:///home/deploy/Signal-engine/packages/database/src/schema.ts), but there are no tables for `market_regime_transitions`, `strategy_regime_evaluations`, `specialization_experiments`, or `specialization_experiment_results`.
- **MTF Engine ([multi-timeframe.ts](file:///home/deploy/Signal-engine/packages/core/src/multi-timeframe.ts)):**
  - `analyzeMultiTimeframe()` (`mtf-v1`) already filters `onlyClosedCandles(raw).filter(c => c.closeTime <= input.snapshotTimestamp)` across `1d`, `4h`, `1h`, `15m`, `5m`, `1m`, ensuring causal closure.

---

## 2. Previous Milestone Baseline to Reproduce (Stage 1)

From [signal-risk-modeling-and-strategy-recovery-final-report.md](file:///home/deploy/Signal-engine/docs/signal-risk-modeling-and-strategy-recovery-final-report.md) (`cost-v2-20bps`, `outcome-v3`):
- `ema-trend-pullback`: `773` trades, `PF 0.8806`, `avgNetR -0.0702R`, `DD 75.41%`, `OOS PF 1.8347` (`1h`: `436` trades, `PF 1.1805`, `OOS PF 2.2895`, `DD 36.10%`; `4h`: `337` trades, `PF 0.5361`).
- `range-breakout-retest`: `89` trades, `PF 1.0089`, `DD 26.29%`, `18` OOS trades (`INSUFFICIENT_SAMPLE`).
- Other 4 strategies: `market-structure-continuation` (`652`, `PF 0.7937`), `support-resistance-rejection` (`688`, `PF 0.5615`), `trend-reversal-momentum` (`533`, `PF 0.7454`), `volatility-expansion-breakout` (`30`, `PF 1.2571`).
