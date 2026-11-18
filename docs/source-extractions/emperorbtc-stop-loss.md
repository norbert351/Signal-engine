# Source Extraction D: EmperorBTC Stop Loss Masterclass

- **Source Title:** Stop Loss Masterclass
- **Author:** EmperorBTC
- **Original Filename:** `Sl.pdf`
- **Page Coverage:** 19 PDF pages (`pdf_page_index_1`: 1–19)
- **Visual Assets:** 18 assets in [emperorbtc-stop-loss/](file:///home/deploy/Signal-engine/research/source-materials/visual-assets/emperorbtc-stop-loss/)

---

## 1. Main Concepts

1. **Purpose of a Stop Loss (Technical Invalidation, Not Arbitrary Money Limits):**
   - A stop loss must be placed at the **technical invalidation point** — the exact price level where the trade idea is proven wrong (e.g., below the structural swing low / support zone / order block for a long, or above the swing high / resistance zone for a short).
   - Placing stops at arbitrary fixed percentages (e.g., "always 1% away") without regard to market structure causes premature stop-outs in normal volatility or insufficient protection when invalidation is closer.
2. **Stop Distance & Position-Size Arithmetic:**
   - Capital risk per trade is fixed first (e.g., `1%` or `2%` of total account equity), and **position size is derived from the structural stop distance**, never the reverse.
   - Core formula:
     $$\text{Risk Amount} = \text{Account Equity} \times \text{Risk \%}$$
     $$\text{Stop Distance \%} = \frac{|\text{Entry Price} - \text{Stop Loss Price}|}{\text{Entry Price}}$$
     $$\text{Position Size (Notional)} = \frac{\text{Risk Amount}}{\text{Stop Distance \%}}$$
     $$\text{Position Units} = \frac{\text{Risk Amount}}{|\text{Entry Price} - \text{Stop Loss Price}|}$$
3. **Leverage Clarification (Educational Examples Only):**
   - The manual illustrates how changing stop distance changes required position size/leverage for the same dollar risk.
   - **Safety Note:** Educational leverage examples in `Sl.pdf` are **not** platform trading recommendations. Signal Engine remains strictly read-only (`tradingExecution=false`) and uses stop distance purely for risk-reward and deterministic validation.

---

## 2. Structural Stop Placement Rules

- **Long Trades:**
  - Place stop loss below the **structural swing low**, **support zone**, or **rejection candle wick** that anchors the setup—with a small buffer so normal wick noise/spread does not prematurely trigger it.
- **Short Trades:**
  - Place stop loss above the **structural swing high**, **resistance zone**, or **rejection candle wick**.
- **Breakout / Retest Trades:**
  - Stop belongs below the reclaimed S/R level (long) or above the broken S/R level (short). If price falls back inside the broken range and holds, the breakout thesis is invalidated.
- **Trailing / Trade Management:**
  - Move stop to breakeven or trail behind newly formed structural Higher Lows (uptrend) / Lower Highs (downtrend) only after market structure confirms continuation.

---

## 3. No-Trade Conditions & Unspecified Details

- **No-Trade Conditions:**
  - If the structural invalidation point is so far away that even with minimum position sizing the Risk-to-Reward (`R:R`) to the first logical target is unfavorable (e.g., `< 1:1.5` or `< 1:2`), **skip the trade**.
  - Never widen a stop loss after entry to avoid taking a loss.
- **Unspecified Details (`UNSPECIFIED`):**
  - Exact buffer size below/above structural lows/highs (e.g., `0.5 * ATR` vs fixed tick/percentage buffer) is **UNSPECIFIED** as a universal formula in `Sl.pdf`.
