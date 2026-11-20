# Market Structure Implementation Specification (Stage 2)

**Date:** 2026-11-20  
**Module:** [market-structure.ts](file:///home/deploy/Signal-engine/packages/core/src/market-structure.ts) & [indicators.ts](file:///home/deploy/Signal-engine/packages/core/src/indicators.ts)

---

## 1. Causal Swing & Structure Events
- **Confirmed Swing:** Bar `i` is a swing high iff `high[i] > high[j]` for all `j in [i - left, i + right], j != i`. Confirmed strictly at bar `i + right` (`confirmedAtTime = candles[i + right].closeTime`).
- **BOS / CHOCH:** Evaluated bar-by-bar (`i = 0..n-1`) starting from `currentTrend = "range"`. A close above `lastConfirmedHigh` emits `CHOCH_UP` if `currentTrend === "down"`, else `BOS_UP`. Symmetric for `lastConfirmedLow`.
- **Protected High / Low:** Most recent confirmed swing high/low that has not yet been closed through.

## 2. Liquidity & Sweep Rules
- **Equal Highs / Lows (`EQH` / `EQL`):** `>= 2` confirmed swings within `tolerancePct = 0.002` (`0.2%`).
- **Session/Calendar Levels:** `PDH`/`PDL` from prior completed UTC day; `PWH`/`PWL` from prior completed UTC week.
- **Liquidity Sweep:** Occurs on bar `i` (`closeTime > level.confirmedAtTime`) when `high > level` (`buyside`) or `low < level` (`sellside`). Classified `REJECTION` if close reclaims back inside the level, else `CONTINUATION`.

## 3. Supply / Demand Zones & Candlestick Context
- **Zone Origin:** Candle `i - 1` preceding an impulse bar `i` with `|close - open| >= 1.3 * ATR(14)`.
- **Invalidation:** A `DEMAND` zone is invalidated if a subsequent candle closes `< zone.lower`; `SUPPLY` if a candle closes `> zone.upper`.
- **Candlestick Patterns:** Evaluated strictly on closed bars; treated as contextual evidence only, never standalone entry triggers.

## 4. Stop-Loss Research Primitives (EmperorBTC Stop Loss Masterclass)
- **Structural Invalidation:** Stop beyond protected swing high/low or sweep wick extreme `+/- 0.2 * ATR(14)` buffer.
- **Volatility-Bounded Stop:** `stopDistancePct = |entry - stop| / entry` checked against policy `maximumStopDistancePct` (`5%`) and `minRewardRisk` (`2.0`).
- **Governance:** Deterministic strategy stop-loss formulas remain unchanged unless separately validated and authorized.
