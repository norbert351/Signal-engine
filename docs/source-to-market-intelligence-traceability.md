# Source-to-Market-Intelligence Traceability (Stage 2)

**Date:** 2026-11-20  
**Authoritative Inputs:** 6 PDFs + EmperorBTC infographic in `research/source-materials/`

| Source Material | Concept / Terminology | Market Intelligence Primitive | Code Implementation | Epistemic Status |
|---|---|---|---|---|
| **Wade FX Market Structure** (`4_5994601076114852448.pdf`) | Confirmed swings, Liquidity Sweep (`SH`), Break in Market Structure (`BMS` / `BOS` / `CHOCH`), Protected High/Low | `findSwings`, `analyzeMarketStructure`, `analyzeLiquidity` | `indicators.ts`, `market-structure.ts` | Deterministic primitive; `WADE-SWEEP-BMS` strategy remains **REJECTED/DISABLED** |
| **Smart Money Concepts** (`SMART MONEY CONCEPTS IN THE FOREX MARKET.pdf`) | `EQH`, `EQL`, `PDH`/`PDL`, `PWH`/`PWL`, Order Block / Displacement | `analyzeLiquidity`, `detectSupplyDemandZones`, `BULLISH/BEARISH_DISPLACEMENT` | `market-structure.ts` | Deterministic context only |
| **Candlestick Trading Bible** (`the-candlestick-trading-bible-(KohanFx.com).pdf`) | Pin bar, Engulfing, Inside/Outside bar at S/R | `detectCandlestickPatterns`, `supportResistance` | `market-structure.ts`, `indicators.ts` | Context-only; never standalone signal |
| **EmperorBTC Trading Manual & Infographic** (`TA 2.pdf`, `E90030FD...jpeg`) | EMA trend alignment, S/R retests, VWAP, momentum | `computeTrendDiagnostics`, `vwap`, `rsi`, `macd` | `market-structure.ts`, `indicators.ts` | Deterministic indicator context |
| **EmperorBTC Stop Loss Masterclass** (`Sl.pdf`) | Structural invalidation, sweep-wick stop, ATR buffer, R:R floor | `validateRisk`, stop-distance bounds | `risk.ts`, `market-structure-implementation-specification.md` | Research primitive; no live strategy modification |
| **TradingWithRayner Trend Reversal** (`The trend reversal trading strategy guide.pdf`) | Trend weakening, structure shift, range contraction/expansion | `computeTrendDiagnostics`, `isRangeBound`, `bollinger` | `market-structure.ts`, `indicators.ts` | Deterministic regime input |
