# Technical Analysis Completeness Report (Stage 2)

**Date:** 2026-11-20  
**Modules:** [indicators.ts](file:///home/deploy/Signal-engine/packages/core/src/indicators.ts), [market-structure.ts](file:///home/deploy/Signal-engine/packages/core/src/market-structure.ts)

---

## 1. Technical Analysis Coverage Matrix

| Category | Primitives Implemented & Verified | Causality / Non-Repainting | Tests |
|---|---|---|---|
| **Trend** | `sma`, `emaSeries`, `trendFromEma`, `computeTrendDiagnostics` (slopes in ATR, distance in ATR, alignment) | Strictly causal; warmup `null`s | `indicators.spec.ts` |
| **Swing & Structure** | `findSwings(left, right)`, `analyzeMarketStructure` (`HH/HL/LH/LL`, `BOS_UP/DOWN`, `CHOCH_UP/DOWN`, `protectedHigh/Low`, `confirmedAtTime`) | Causal `currentTrend = "range"` init; non-repainting verified | `indicators.spec.ts`, `nonRepaintingVerified=true` |
| **Liquidity** | `analyzeLiquidity` (`EQH`, `EQL`, `PDH/PDL`, `PWH/PWL`, `SWING_HIGH/LOW`, `REJECTION` vs `CONTINUATION` sweeps) | Sweeps require `closeTime > confirmedAtTime` | `indicators.spec.ts` |
| **Supply & Demand** | `supportResistance`, `detectSupplyDemandZones` (`SUPPLY`/`DEMAND`, `mitigated`, `retests`, `invalidated`) | Forward-only tracking from `originIndex + 1` | `indicators.spec.ts` |
| **Candlesticks** | `detectCandlestickPatterns` (`BULLISH/BEARISH_PIN_BAR`, `ENGULFING`, `INSIDE_BAR`, `OUTSIDE_BAR`, `DISPLACEMENT`) | Closed bars only; context-only | `indicators.spec.ts` |
| **Volatility & Momentum** | `trueRange`, `atr`, `atrPercent`, `adx` (`+DI/-DI`), `bollinger`, `rsi`, `macd`, `vwap`, `relativeVolume`, `isRangeBound` | Strictly causal | `indicators.spec.ts` |
