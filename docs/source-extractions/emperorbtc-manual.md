# Source Extraction C: EmperorBTC Trading Manual & Strategy Image

- **Source Title:** EmperorBTC Trading Manual (`TA 2.pdf`) + Standalone Strategy Infographic (`E90030FD-7044-435D-B9C6-EF1D906E84E6.jpeg`)
- **Author:** EmperorBTC
- **Original Filenames:** `TA 2.pdf` (188 PDF pages) and `E90030FD-7044-435D-B9C6-EF1D906E84E6.jpeg` (900x506 JPEG)
- **Page Coverage:** 188 PDF pages (`pdf_page_index_1`: 1–188; preliminary markdown was truncated at 31,337 chars vs 137,933 chars in full PDF)
- **Visual Assets:** 226 assets in [emperorbtc-manual/](file:///home/deploy/Signal-engine/research/source-materials/visual-assets/emperorbtc-manual/) + 1 standalone image [emperorbtc-strategy-1.jpeg](file:///home/deploy/Signal-engine/research/source-materials/visual-assets/emperorbtc-strategy-image/emperorbtc-strategy-1.jpeg)
- **Market Context:** Primarily Cryptocurrency (BTC, ETH, altcoins) spot and derivatives/perpetuals.

---

## 1. Main Concepts Covered Across the Full Manual

1. **Market Structure & Trend:** HH/HL (uptrend), LH/LL (downtrend), Market Structure Break (`MSB`), range-bound consolidation.
2. **Support & Resistance (`S/R`) & S/R Flips:** Horizontal levels with multiple touches; resistance turning into support after breakout/retest (and vice versa).
3. **Price Action & Candlestick Patterns:** Hammers, Shooting Stars, Dojis, Engulfing candles, Order Blocks / Breaker Blocks, Swing Failure Patterns (`SFP`).
4. **Indicators & Volume Context:**
   - Moving Averages (`EMA` / `SMA`, e.g., 50/200 MA crossovers, dynamic S/R).
   - `RSI` (momentum & bullish/bearish divergences).
   - Volume confirmation on breakouts vs low-volume fakeouts.
   - **Pivot Points + VWAP + Stochastic RSI** day-trading system (PDF pp. 142–149).
5. **Risk Management & Trading Psychology:** Stop-loss placement at invalidation, R:R discipline, avoiding revenge trading and FOMO.

---

## 2. Special Investigation: EmperorBTC Strategy Image (`CRYPTO DAY TRADING STRATEGY 1`) & Manual Verification (PDF pp. 142–149)

Cross-referencing [emperorbtc-strategy-1.jpeg](file:///home/deploy/Signal-engine/research/source-materials/visual-assets/emperorbtc-strategy-image/emperorbtc-strategy-1.jpeg) against `TA 2.pdf` pages 142–149 resolves every specification detail:

| Component | Verified Specification from Manual + Image | Status / Gaps |
|---|---|---|
| **Pivot Formula** | TradingView **Pivot Points Standard** with `Type: Fibonacci`, `Show historical pivots: true`, `Pivots Timeframe: Daily`, `Number Of Pivots Back: 15` (screenshot on `TA 2.pdf` p. 143). Manual p. 144 also notes HPotter custom Pivot Point indicator as an alternative. All `P`, `R1–R5`, `S1–S5` lines are treated as S/R lines of interest. | **VERIFIED** |
| **VWAP Calculation & Anchor** | Standard TradingView **session-anchored VWAP** (`TA 2.pdf` p. 145). Works best on intraday timeframes **`< 4H`** (examples use `15m` and `5m`). | **VERIFIED** |
| **Stochastic RSI Parameters** | Uses `%K` (fast, blue) crossing `%D` (slow, red). `TA 2.pdf` p. 146 explicitly states: *"We will not deal with the concept of over-bought and over sold here"* — only the K/D crossover is used. | Numeric `(K, D, RSI, Stoch)` lengths are **UNSPECIFIED** in text/image (TradingView default is `3, 3, 14, 14`). |
| **Bullish / Bearish Crossover** | Bullish: `%K` crosses above `%D`. Bearish: `%K` crosses below `%D`. | **VERIFIED** |
| **VWAP Break** | Price candle closes/breaks above VWAP (for longs) or below VWAP (for shorts). | **VERIFIED** |
| **Pivot S/R Usage** | Price bounces off a Pivot S/R line or breaks through a Pivot S/R line in trade direction. | **VERIFIED** |
| **Sequence of Conditions** | All 3 core conditions (Stoch RSI cross, VWAP break, Pivot S/R bounce or break) must be present, **in any sequence** (`TA 2.pdf` p. 146–147). | **VERIFIED** |
| **Volume Confirmation** | **Optional** (not mandatory, increases probability when volume expands on the breakout/signal). | **VERIFIED** |
| **Candlestick Confirmation** | **Optional** as a named pattern (e.g., Hammer, Reversal Doji increases probability), **mandatory** as a next-candle trigger break (next candle breaking high of signal candle for long, or low for short, `TA 2.pdf` p. 147–148). | **VERIFIED** |
| **Invalidation & Stop Loss** | Placed below the swing low / signal candle low / Pivot S/R level (for longs) or above swing high / signal candle high / Pivot S/R (for shorts). | Exact fixed buffer distance is **UNSPECIFIED** (structural placement). |
| **Target Selection** | Next Pivot Point level (`R1/R2/...` or `S1/S2/...`) or opposing S/R. | **VERIFIED** |
| **Unsuitable Market Conditions** | Higher timeframes (`>= 4H`) where session VWAP loses intraday meaning; choppy/low-volume sideways compression around VWAP with repeated whipsaw crosses. | **VERIFIED** |

---

## 3. Additional Setups in `TA 2.pdf`

1. **S/R Flip + Retest:** Breakout of major horizontal resistance on high volume -> wait for retest as support -> enter on bullish confirmation candle with SL below support.
2. **Swing Failure Pattern (`SFP`):** Price wicks above a key swing high (or below swing low) and closes back inside the prior range, trapping breakout traders -> enter toward opposite range boundary with SL above the sweep wick.
3. **RSI Divergence Reversal:** Higher high in price with lower high in RSI (bearish divergence) at HTF resistance, or lower low in price with higher low in RSI (bullish divergence) at HTF support.

---

## 4. Unclear / Missing Information

- Numeric Stoch RSI parameters `(smoothK, smoothD, lengthRSI, lengthStoch)` are **UNSPECIFIED** in `TA 2.pdf` and the standalone JPEG; standard TradingView defaults `(3, 3, 14, 14)` are assumed only as an explicit implementation hypothesis if tested.
- Exact maximum bar gap allowed between the 3 conditions ("any sequence") is **UNSPECIFIED** in the manual (visual examples show conditions occurring within roughly 1–6 candles of each other on `15m`).
