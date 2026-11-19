# Source-Derived Deterministic Rule Specifications

This document formalizes the candidate deterministic trading rules derived from the 6 trading reference PDFs and the EmperorBTC strategy infographic for **isolated research and ablation testing only**.

> **Safety Invariant:** None of these specifications are activated for live signals or trading (`tradingExecution=false`; all strategies remain `enabled=false, approved=false`).

---

## Specification 1: `EMP-DAY-1` (EmperorBTC Crypto Day Trading Strategy 1)

- **Authoritative Sources:** `TA 2.pdf` pp. 142–149 + `E90030FD-7044-435D-B9C6-EF1D906E84E6.jpeg`
- **Eligible Timeframes:** Intraday strictly `< 4H` (evaluated on `15m` in research ablations)
- **Deterministic Indicators:**
  1. **Daily Fibonacci Pivot Points Standard:** Computed strictly from the **prior completed UTC day's** `(H_prev, L_prev, C_prev)` (zero lookahead):
     - $P = (H_{\text{prev}} + L_{\text{prev}} + C_{\text{prev}}) / 3$, $R = H_{\text{prev}} - L_{\text{prev}}$
     - $R_1 = P + 0.382R$, $R_2 = P + 0.618R$, $R_3 = P + 1.000R$
     - $S_1 = P - 0.382R$, $S_2 = P - 0.618R$, $S_3 = P - 1.000R$
  2. **Session-Anchored VWAP:** Reset daily at `00:00 UTC` using typical price $(H + L + C)/3$ weighted by bar volume.
  3. **Stochastic RSI:** `%K` / `%D` crossover (`%K` crosses above `%D` for LONG; `%K` crosses below `%D` for SHORT). Overbought/oversold thresholds are **ignored** per `TA 2.pdf` p. 146.
     - *Explicit Parameter Hypothesis (unspecified in source):* TradingView defaults `(smoothK=3, smoothD=3, rsiLen=14, stochLen=14)` and condition-alignment window `W = 6` bars.
- **Entry Trigger:**
  - Within window `W = 6` completed bars (any sequence): (a) Stoch RSI K/D cross in trade direction, (b) close breaks above/below session VWAP in trade direction, (c) bar touches/bounces or breaks a Daily Fibonacci Pivot level (`P`, `S1–S3`, `R1–R3`) within `0.25 * ATR(14)`.
  - Next completed candle closes beyond signal candle high (LONG) or low (SHORT) (or immediate close confirmation in baseline ablation).
- **Stop Loss & Target:**
  - **SL:** Structural low of recent `5` bars or signal candle low minus `0.25 * ATR(14)` (LONG); symmetric above high (SHORT).
  - **Target:** `>= 2.0R` (or next Daily Fibonacci Pivot level if `R:R >= 2.0`).

---

## Specification 2: `CTB-SR-PIN-ENGULF` (Candlestick Bible S/R + Trend Confluence)

- **Authoritative Source:** `the-candlestick-trading-bible-(KohanFx.com).pdf` (pp. 10–120)
- **Conditions (No Isolated Candle Signals):**
  1. HTF trend alignment (`EMA20 > EMA50` for LONG; `EMA20 < EMA50` for SHORT).
  2. Price touches a confirmed Support (LONG) or Resistance (SHORT) swing cluster within `0.5 * ATR(14)`.
  3. **Pattern Trigger on Completed Candle:**
     - **Pin Bar / Hammer (LONG):** Lower wick $\ge 2 \times \text{body}$, upper wick $\le 0.5 \times \text{body}$, body in upper third of range.
     - **Shooting Star / Bearish Pin (SHORT):** Upper wick $\ge 2 \times \text{body}$, lower wick $\le 0.5 \times \text{body}$, body in lower third of range.
     - **Bullish/Bearish Engulfing:** Current body completely engulfs prior opposite-color body.
- **Stop Loss & Target:**
  - **SL:** Beyond signal candle wick extreme minus/plus `0.2 * ATR(14)` buffer.
  - **Target:** `2.0R` (and `3.0R` optional second target).

---

## Specification 3: `WADE-SWEEP-BMS` (Liquidity Sweep + BMS Structural Reversal/Continuation)

- **Authoritative Source:** `4_5994601076114852448.pdf` (pp. 46–118)
- **Conditions (Anti-Lookahead Confirmed Swings):**
  1. Identify confirmed prior swing high/low (`left=2, right=2`, confirmed strictly after `right` bars).
  2. **Liquidity Sweep (`SH`):** Bar wicks beyond prior confirmed swing low (LONG) or swing high (SHORT) and closes back inside the range.
  3. **Break in Market Structure (`BMS`):** Subsequent completed candle within `8` bars closes beyond the opposing internal swing (`BOS`/`CHOCH`).
- **Stop Loss & Target:**
  - **SL:** Beyond the sweep wick extreme minus/plus `0.2 * ATR(14)` (asset-native volatility buffer; replaces FX-only `10-pip` constant).
  - **Target:** `2.0R` minimum.
