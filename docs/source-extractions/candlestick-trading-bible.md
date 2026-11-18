# Source Extraction B: The Candlestick Trading Bible

- **Source Title:** The Candlestick Trading Bible
- **Author:** Unspecified (distributed via KohanFx.com)
- **Original Filename:** `the-candlestick-trading-bible-(KohanFx.com).pdf`
- **Page Coverage:** 168 PDF pages (`pdf_page_index_1`: 1–168; preliminary markdown was truncated at 47,874 chars vs 130,532 chars in full PDF)
- **Visual Assets:** 178 assets in [candlestick-trading-bible/](file:///home/deploy/Signal-engine/research/source-materials/visual-assets/candlestick-trading-bible/)

---

## 1. Main Concepts

1. **Candlestick Anatomy & Psychology:**
   - Open, High, Low, Close (`OHLC`), real body vs upper/lower shadows (wicks).
   - Long wicks indicate rejection of higher/lower prices; large bodies indicate conviction/momentum; small bodies (Doji/Spinning Top) indicate indecision.
2. **Context Over Pattern Isolation (Core Rule):**
   - The source explicitly emphasizes that **candlestick patterns must NEVER be traded in isolation**.
   - Valid signals require **confluence** with:
     - Market structure (Trending vs Ranging).
     - Horizontal **Support & Resistance (`S/R`)** zones.
     - Dynamic S/R (**Trendlines** and **Moving Averages**, e.g., 21 EMA / 50 EMA / 200 SMA in examples).
     - **Top-down multi-timeframe analysis** (HTF direction/levels + LTF entry trigger).

---

## 2. Candlestick Patterns & Exact Definitions

1. **Engulfing Pattern (Bullish / Bearish):**
   - Two-candle reversal pattern at key S/R or trend pullback.
   - *Bullish Engulfing:* Small bearish candle followed by a larger bullish candle whose real body completely engulfs the prior candle's real body.
   - *Bearish Engulfing:* Small bullish candle followed by a larger bearish candle whose real body completely engulfs the prior candle's real body.
2. **Doji & Variations:**
   - Open and close are equal or nearly equal (very small/flat real body).
   - *Dragonfly Doji:* Long lower shadow, minimal/no upper shadow, open/close near the high (bullish rejection at support).
   - *Gravestone Doji:* Long upper shadow, minimal/no lower shadow, open/close near the low (bearish rejection at resistance).
3. **Morning Star & Evening Star:**
   - Three-candle reversal patterns:
     - *Morning Star (Bullish):* Large bearish candle -> small-bodied indecision candle (star/doji) -> strong bullish candle closing well into the first candle's body.
     - *Evening Star (Bearish):* Large bullish candle -> small-bodied indecision candle -> strong bearish candle closing well into the first candle's body.
4. **Hammer & Shooting Star:**
   - *Hammer (Bullish):* Small real body near the top of the range, lower shadow at least `2x` the body length, little/no upper shadow, occurring after a decline at support.
   - *Shooting Star (Bearish):* Small real body near the bottom of the range, upper shadow at least `2x` the body length, little/no lower shadow, occurring after a rally at resistance.
5. **Harami (Bullish / Bearish):**
   - Two-candle pattern where the second candle's real body is completely contained inside the first candle's real body (signals momentum loss / potential reversal when at key S/R).
6. **Tweezer Tops & Tweezer Bottoms:**
   - Two consecutive candles with matching (or nearly matching) highs at resistance (*Tweezer Top*) or matching lows at support (*Tweezer Bottom*), showing failed breakout / double rejection.
7. **Pin Bar (Bullish / Bearish Rejection Bar):**
   - Single-candle reversal bar with a small real body ("nose" minimal or absent) and a prominent rejection wick protruding through a key S/R level or moving average.
   - Emphasizes trading **with the HTF trend** on pullbacks or at strong range boundaries.
8. **Inside Bar:**
   - A candle whose entire high-to-low range is contained within the prior ("mother") candle's high-to-low range.
   - Used primarily as a **trend-continuation** breakout setup in strong trends (or reversal at major HTF S/R), entering on breakout of the mother bar high/low.
9. **False Breakout (Fakey / Pin Bar False Break):**
   - Price breaks above resistance or below support (or breaks an inside bar in one direction), traps breakout traders, and closes back inside the range/level with a rejection wick or engulfing bar.

---

## 3. Setup Conditions, Entry, Stop Loss & Risk Management

- **Top-Down Workflow:**
  1. Identify HTF trend/range on Weekly / Daily.
  2. Mark major S/R levels, trendlines, and dynamic MAs.
  3. Wait for price to pull back to the key level.
  4. Look for a qualifying candlestick signal (Pin Bar, Engulfing, Inside Bar, Morning/Evening Star, etc.) at that level.
- **Entry Logic:**
  - Standard entry on close of the confirmation candle or on a break of the signal candle's high (bullish) / low (bearish).
  - Some Pin Bar examples show a `50%` retracement limit entry of the pin bar's range to improve R:R.
- **Stop-Loss & Invalidation Logic:**
  - Placed just beyond the signal candle's rejection wick (e.g., below Pin Bar / Hammer low, or above Shooting Star high) or beyond the S/R zone.
- **Target & Management Logic:**
  - Next major S/R swing level; examples emphasize minimum `1:2` Risk-to-Reward (`R:R`) or higher.
- **Money Management:**
  - Fixed percentage risk per trade (commonly `1%–2%` of account capital).
  - Never risk capital that violates position sizing rules; avoid overtrading low-quality setups in choppy/sideways middle-of-range markets.

---

## 4. No-Trade Conditions & Unspecified Details

- **No-Trade Conditions:**
  - Candlestick patterns appearing in the middle of nowhere (no S/R, trendline, or MA confluence).
  - Small/weak candles inside tight, choppy consolidation without clear range boundaries.
  - Trading against a strong HTF trend without major HTF S/R reversal evidence.
- **Unclear / Unspecified Details (`UNSPECIFIED`):**
  - Exact numeric wick-to-body threshold for Pin Bars vs Hammers is described visually (e.g., wick >= 2x body, small body at one end) rather than a single rigid mathematical formula across all chapters.
  - Exact MA periods are illustrative (`21 EMA`, `50 EMA`) rather than mandatory universal constants.
