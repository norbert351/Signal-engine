# Source Visual Analysis Report

**Branch:** `research/complete-trading-knowledge-integration`  
**Visual Asset Index:** [index.json](file:///home/deploy/Signal-engine/research/source-materials/visual-assets/index.json)  
**Complete Page Index:** [page-index.json](file:///home/deploy/Signal-engine/research/source-materials/visual-assets/page-index.json)

## 1. Executive Summary

All 6 authoritative PDFs (613 pages total) and 1 standalone EmperorBTC strategy infographic (`E90030FD-7044-435D-B9C6-EF1D906E84E6.jpeg`) were visually inspected and indexed. A total of **627 visual assets** were extracted into `research/source-materials/visual-assets/` (~54.2 MB total), comprising:

- **507** unique embedded images extracted from the PDFs (deduplicated across repeated decorative/header elements where applicable, preserving page mappings)
- **119** rendered PDF pages (generated for low-text pages, vector-only chart pages, or pages with complex chart annotations)
- **1** standalone strategy infographic copy (`emperorbtc-strategy-image/emperorbtc-strategy-1.jpeg`)

| Source ID | Original Filename | PDF Pages | Embedded Images | Rendered Pages | Standalone | Total Visual Assets |
|---|---|---:|---:|---:|---:|---:|
| `wade-fx-setups` | `4_5994601076114852448.pdf` | 153 | 89 | 45 | 0 | 134 |
| `candlestick-trading-bible` | `the-candlestick-trading-bible-(KohanFx.com).pdf` | 168 | 110 | 68 | 0 | 178 |
| `emperorbtc-manual` | `TA 2.pdf` | 188 | 224 | 2 | 0 | 226 |
| `emperorbtc-stop-loss` | `Sl.pdf` | 19 | 18 | 0 | 0 | 18 |
| `rayner-reversal` | `The trend reversal trading strategy guide.pdf` | 18 | 21 | 1 | 0 | 22 |
| `smart-money-concepts` | `SMART MONEY CONCEPTS IN THE FOREX MARKET.pdf` | 67 | 45 | 3 | 0 | 48 |
| `emperorbtc-strategy-image` | `E90030FD-7044-435D-B9C6-EF1D906E84E6.jpeg` | N/A | 0 | 0 | 1 | 1 |
| **Total** | | **613** | **507** | **119** | **1** | **627** |

---

## 2. Per-Source Visual Findings & Grounding Highlights

### 2.1 `emperorbtc-strategy-image` (`E90030FD-7044-435D-B9C6-EF1D906E84E6.jpeg`)
- **Asset:** [emperorbtc-strategy-1.jpeg](file:///home/deploy/Signal-engine/research/source-materials/visual-assets/emperorbtc-strategy-image/emperorbtc-strategy-1.jpeg) (900x506 JPEG, SHA-256 `37223f5c106a8ef1b44c1d766734503f3ca5cb0034d65f2f97914ff7c94bd171`)
- **Visual Content:** Titled **"CRYPTO DAY TRADING STRATEGY 1"**. Shows a 15-minute TradingView chart example with three indicator/structure layers:
  1. **Pivot Points (Standard)** — horizontal daily pivot levels (`P`, `R1`-`R5`, `S1`-`S5`) acting as support/resistance zones.
  2. **VWAP** — continuous intraday session-anchored VWAP line plotted over candles.
  3. **Stochastic RSI** — oscillator sub-pane showing fast `%K` (blue) and slow `%D` (red) lines.
- **Visual Rules Depicted:**
  - Three required conditions: (1) Stoch RSI bullish/bearish crossover, (2) VWAP break (price crossing above/below VWAP), (3) Bounce or break of Pivot Point S/R.
  - Optional/secondary visual confirmation: volume expansion and reversal candlestick (Hammer / Reversal Doji).
  - Entry triggered on next candle confirmation breaking the signal candle's high (for longs) or low (for shorts).
- **Cross-Verification with `TA 2.pdf`:** Directly matches `TA 2.pdf` PDF pages 142–149 (printed pages ~141–148). Importantly, `TA 2.pdf` p. 143 screenshot reveals the exact TradingView Pivot Points Standard configuration (`Type: Fibonacci`, `Pivots Timeframe: Daily`, `Number Of Pivots Back: 15`), and p. 146 explicitly notes that Stoch RSI overbought/oversold thresholds are **not** used in this setup—only the K/D crossover is used. Numeric Stoch/RSI lengths are **UNSPECIFIED** in both the image and the manual (TradingView defaults are 3, 3, 14, 14).

### 2.2 `wade-fx-setups` (`4_5994601076114852448.pdf`)
- **Structure:** 153-page landscape slide deck heavy in TradingView screenshots, annotated schematic diagrams, and 36+ low-text/image-only pages where chart labels carry the actual rules.
- **Key Visual-Only / Low-Text Findings:**
  - **Session Killzones (UTC+2):** Visual diagrams specify Asian Session (`02:00–08:00`), London Open (`09:00–11:00` / `12:00`), and New York Open (`14:00–16:00` / `17:00`).
  - **Fibonacci / OTE:** Visual diagrams mark `0%`, `50%` (Equilibrium), `61.8%`, `70.5%`, `78.6%` (`OTE`), `100%` (and negative extensions `-27.2%`, `-61.8%` for targets).
  - **Turtle Soup & Sweep Mechanics:** Annotated charts show stop hunts sweeping `5–20+ pips` beyond range highs/lows with a minimum `10-pip` LTF stop loss guideline in intraday examples.
  - **Order Block & FVG:** Chart annotations define Order Block as the last opposite-colored candle prior to a Break in Market Structure (BMS); PDF p. 111 chart explicitly labels a Fair Value Gap (`FVG`) alongside the OB/BMS sequence.
  - **Patterns:** `SH + BMS + RTO` (Stop Hunt + Break in Market Structure + Return to Order Block) and `SMS + BMS + RTO` (Shift in Market Structure + BMS + RTO) are illustrated with step-by-step schematic charts.

### 2.3 `candlestick-trading-bible` (`the-candlestick-trading-bible-(KohanFx.com).pdf`)
- **Structure:** 168 pages; preliminary markdown was truncated at 47,874 chars vs 130,532 chars in full PDF. Contains 110 embedded illustrations/charts and 68 rendered pages for vector/diagram clarity.
- **Key Visual Findings:**
  - Candlestick anatomy diagrams (body, upper/lower shadows, open/close polarity).
  - Pattern diagrams for Engulfing, Doji (Standard, Dragonfly, Gravestone), Morning/Evening Star, Hammer, Shooting Star, Harami, Tweezer Tops/Bottoms, Pin Bars, and Inside Bars (both reversal and continuation contexts).
  - Annotated chart examples explicitly warn **against** trading candlestick patterns in isolation; visual examples require confluence with Support/Resistance, Trendlines, Moving Averages, or Market Structure (trending vs ranging context), plus top-down timeframe alignment and risk/reward ratios (typically >= 1:2 in examples).

### 2.4 `emperorbtc-manual` (`TA 2.pdf`)
- **Structure:** 188 pages; preliminary markdown was truncated at 31,337 chars vs 137,933 chars in full PDF. Contains 224 embedded images + 2 rendered pages.
- **Key Visual Findings:**
  - Extensive TradingView chart screenshots covering: Market Structure (HH/HL, LH/LL, MSB), Support & Resistance flips (S/R flips), Trendlines, Moving Averages (EMA/SMA), Fibonacci retracements, Volume & Open Interest/Funding context, RSI divergences, Candlestick patterns, and the complete **Pivot + VWAP + Stoch RSI Day Trading Strategy** (pages 142–149).
  - Visual screenshots on p. 143–147 provide exact TradingView indicator UI settings that are absent from plain text extraction.

### 2.5 `emperorbtc-stop-loss` (`Sl.pdf`)
- **Structure:** 19 pages; text is mostly embedded or accompanied by 18 high-resolution chart/diagram images.
- **Key Visual Findings:**
  - Visual examples distinguish **structural invalidation** (placing stops beyond swing highs/lows, S/R levels, or order blocks where the trade thesis is disproven) from arbitrary percentage/dollar stops.
  - Worked arithmetic tables and chart annotations demonstrate fixed-fractional position sizing (`Position Size = Risk Amount / Stop Distance`), showing how wider structural stops require smaller position sizes to keep capital risk constant (e.g., 1%–2% account risk).

### 2.6 `rayner-reversal` (`The trend reversal trading strategy guide.pdf`)
- **Structure:** 18 pages; 21 embedded images + 1 rendered page.
- **Key Visual Findings:**
  - Diagrams of the **4 Market Stages** (Stage 1: Accumulation / Basing, Stage 2: Advancing, Stage 3: Distribution / Topping, Stage 4: Declining).
  - Multi-timeframe chart pair (Daily Support + 1H Accumulation range) illustrating breakout entry and pullback entry with structural stop-loss placement below the accumulation range low / swing low.

### 2.7 `smart-money-concepts` (`SMART MONEY CONCEPTS IN THE FOREX MARKET.pdf`)
- **Structure:** 67 pages; preliminary markdown was truncated at 55,314 chars vs 91,892 chars in full PDF. Contains 45 embedded images + 3 rendered pages.
- **Key Visual Findings:**
  - Schematic diagrams for Supply & Demand zone types: `RBD` (Rally-Base-Drop), `RBR` (Rally-Base-Rally), `DBR` (Drop-Base-Rally), `DBD` (Drop-Base-Drop).
  - Annotated Forex charts showing Break of Structure (BOS), Change of Character (ChoCH), Imbalance / Fair Value Gap (FVG), Zone Refinement (HTF POI -> LTF refined zone), Liquidity sweeps, and Lower-Timeframe confirmation entries.

---

## 3. Page Indexing Convention

All extraction documents and database records strictly distinguish:
- **`pdf_page_index_1`**: 1-based physical page number in the PDF file (e.g., `p. 143` of 188).
- **`pdf_page_index_0`**: 0-based index (`pdf_page_index_1 - 1`) used by PyMuPDF.
- **`printed_page`**: Printed footer/header page number inside the document when present (recorded as `None` / `UNSPECIFIED` when slides or unnumbered pages omit printed numbers).
