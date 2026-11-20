# Market Regime Detection Design (Stage 3)

**Date:** 2026-11-20  
**Module:** [market-regime.ts](file:///home/deploy/Signal-engine/packages/core/src/market-regime.ts)

---

## 1. Multi-Input Deterministic Architecture

`detectMarketRegime()` (`regime-v1`) combines:
1. **Swing Structure:** Causal `analyzeMarketStructure()` (`trend`, `BOS`/`CHOCH`, `protectedHigh`/`protectedLow`).
2. **Trend Diagnostics:** `EMA20`/`EMA50` alignment and ATR-normalized slopes (`computeTrendDiagnostics()`).
3. **Directional Strength:** `ADX(14)`, `+DI(14)`, `-DI(14)`.
4. **Volatility & Compression:** `ATR(14)`, `relativeAtr` (`ATR / avg_prior_20_ATR`), `Bollinger(20, 2)` bandwidth ratio (`bbWidthRatio`), and `isRangeBound(40, 4)`.
5. **Volume Context:** `relativeVolume(20)`.

## 2. Output Schema & Governance

- Separates **volatilityState** (`EXPANSION | NORMAL | CONTRACTION`) from **regime** (`TRENDING_BULLISH`, `TRENDING_BEARISH`, `RANGING`, `CONSOLIDATING`, `VOLATILITY_EXPANSION`, `VOLATILITY_CONTRACTION`, `BREAKOUT`, `TRANSITIONING`, `UNCERTAIN`).
- Returns `evidenceStrength` (`0..100`) explicitly labelled `calibrationNote: "uncalibrated_deterministic_score"` (never presented as a calibrated probability).
- Returns `supportingConditions`, `contradictingConditions`, `relevantLevels`, `regimeStartTimestamp`, `lastUpdatedTimestamp`, `dataQualityState`, and `invalidationConditions`.
- Any `UNAVAILABLE`, `INVALID`, or `STALE` data-quality state forces `regime = "UNCERTAIN"` and `evidenceStrength = 0`.
