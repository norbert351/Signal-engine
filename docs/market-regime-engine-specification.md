# Market Regime Engine v2 Specification (Stage 2)

**Date:** 2026-11-20  
**Module:** [regime-engine-v2.ts](file:///home/deploy/Signal-engine/packages/core/src/regime-engine-v2.ts) (`regime-v2`)  
**Unit Tests:** [regime-engine-v2.spec.ts](file:///home/deploy/Signal-engine/packages/core/src/regime-engine-v2.spec.ts)

---

## 1. Multi-Dimensional Non-Mutually-Exclusive Regime Model

`detectMarketRegimeV2()` replaces single-label regime collapse with four independent, causally computed dimensions:

1. **Trend State (`RegimeTrendState`):**
   - `STRONG_UPTREND`: Bullish EMA20 > EMA50 alignment, `ADX14 >= 25`, `+DI14 > -DI14`.
   - `WEAK_UPTREND`: Bullish EMA alignment with `ADX14 < 25` or `+DI14 <= -DI14`.
   - `STRONG_DOWNTREND`: Bearish EMA20 < EMA50 alignment, `ADX14 >= 25`, `-DI14 > +DI14`.
   - `WEAK_DOWNTREND`: Bearish EMA alignment with `ADX14 < 25` or `-DI14 <= +DI14`.
   - `RANGING`: Bounded range (`isRangeBound`) with narrow EMA spread (`< 0.35%`) and `ADX14 < 18`, or `ADX14 < 15`.
   - `TRANSITIONING`: Mixed EMA alignment or transition state.
2. **Volatility State (`RegimeVolatilityState`):**
   - `VERY_LOW`: `relativeAtr <= 0.65` or `atrPct <= 0.35%`.
   - `LOW`: `relativeAtr <= 0.85` or `bbWidthRatio <= 0.75`.
   - `NORMAL`: Baseline regime.
   - `HIGH`: `relativeAtr >= 1.25` or `bbWidthRatio >= 1.35`.
   - `EXTREME`: `relativeAtr >= 1.65` or `atrPct >= 4.5%`.
3. **Market Structure State (`RegimeStructureState`):**
   - `BULLISH_STRUCTURE`, `BEARISH_STRUCTURE`, `RANGE_STRUCTURE`, `STRUCTURE_TRANSITION` (recent `CHOCH` without `BOS`), `STRUCTURE_INVALIDATED` (close breached `protectedHigh`/`protectedLow`).
4. **Market Participation State (`RegimeParticipationState`):**
   - `BROAD_MARKET_ALIGNMENT`, `MIXED_MARKET_PARTICIPATION`, `WEAK_MARKET_PARTICIPATION`, `MARKET_WIDE_STRESS`.

---

## 2. Causal Guarantees & Snapshot Schema

Every `MarketRegimeSnapshotV2` includes:
- `snapshotKey` (deterministic hash of `instrument|timeframe|evaluationTimestamp|regime-v2`).
- `inputCandleTimestamps` (`firstOpenTime`, `lastCloseTime`, `candleCount`).
- `indicators` (`adx14`, `plusDi14`, `minusDi14`, `ema20`, `ema50`, `emaSpreadPct`, `atr14`, `atrPct`, `relativeAtr`, `bbWidthRatio`, `relativeVolume`).
- `evidenceStrength` (`0..100`) and `missingDataWarnings`.
- **Causal filter:** Any candle with `closeTime > evaluationTimestamp` or `!complete` is strictly rejected and logged in `missingDataWarnings`.
