# Track B: Swing Strategy Research Design (`4h` & `1d`)

**Track Scope:** Crypto perpetuals (`binance_usdm`, 19 enabled symbols, excluding `TONUSDT`)  
**Primary Timeframes:** `4h` and `1d` (with `1d` / `1w` structural context)  
**Execution Posture:** Research-only (`tradingExecution = false`, `enabled = false`, `approved = false`).  
**Separation Mandate:** Track B results, validation windows, holding periods, funding accrual, and qualification outcomes are reported strictly separately from Track A.

---

## 1. Track B Hypotheses & Structural Advantages

Higher-timeframe swing setups (`4h` and `1d`) naturally mitigate the primary `v1` failure cause (**LTF transaction cost drag**):
- With `2.0%–3.5%` structural stops, `20–30 bps` round-trip fees/slippage represent only `0.06R–0.15R` instead of `0.25R–0.45R` on `15m`.
- Multi-day holding periods (`3–45` days) shift the dominant cost component from entry/exit spread to **funding rate carry** (`~1–3 bps` per 8h), which must be explicitly modeled in Track B.
- Lower trade frequency per symbol is compensated by **36 months (`3 years`)** of `4h` (~6,570 bars/symbol) and `1d` (~1,095 bars/symbol) history across all 19 symbols, plus cross-symbol portfolio simulation.

---

## 2. Track B Candidate Roster (6 Variants)

1. **`NX-SWING-4H-MS-BOS-V1`** (`4h`, HTF `1d`)  
   - *Hypothesis:* `4h` `BOS` + OTE pullback (`61.8%–78.6%`) gated by `1d` `EMA20 > EMA50` and `4h ADX >= 20` with `0.75*ATR(14)` structural buffers and `2.0%` stop floor overcomes `KB-MS-BOS-RETEST-4H`'s chop drawdowns.
   - *Citations:* `wade-fx-setups:p005`, `wade-fx-setups:p079`, `emperorbtc-stop-loss:p001`.
2. **`NX-SWING-4H-EMA-TREND-V1`** (`4h`, HTF `1d`)  
   - *Hypothesis:* Multi-day trend continuation via `4h` pullbacks into `EMA20/EMA50` aligned with `1d` trend (`ADX >= 20`) and candlestick rejection (`engulfing`/`pin`), protected by `2.0*ATR(14)` structural stops.
   - *Citations:* `emperorbtc-manual:p142`, `candlestick-trading-bible:p010`, `emperorbtc-stop-loss:p001`.
3. **`NX-SWING-4H-OB-MITIGATION-V1`** (`4h`, HTF `1d`)  
   - *Hypothesis:* `1d`-biased `4h` Order Block mitigation confirmed by `4h ChoCH` (`CONFLICT-OB-DEFINITION-SMC-VS-WADE`) captures `2.8R` swing legs while filtering unconfirmed counter-trend catches.
   - *Citations:* `smart-money-concepts:p018`, `smart-money-concepts:p042`, `emperorbtc-stop-loss:p001`.
4. **`NX-SWING-4H-STAGE-REV-V1`** (`4h`, HTF `1d`)  
   - *Hypothesis:* `KB-RAYNER-STAGE-REV-4H` failed (`OOS PF=0.3687`) because it shorted/longed against strong `1d` trends. Gating stage breakouts with multi-bar ATR compression + `1d` exhaustion/non-countertrend filter (`1d ADX < 30` against direction) prevents trend-steamroll losses.
   - *Citations:* `rayner-reversal:p006`, `emperorbtc-stop-loss:p001`.
5. **`NX-SWING-1D-DONCHIAN-TREND-V1`** (`1d`)  
   - *Hypothesis:* Classic crypto macro momentum: `1d` 20-day Donchian breakout aligned with `EMA20 > EMA50` and `ADX(14) >= 18`, `3.0%` min stop floor (`2.0*ATR(14)`), and `3.0R` target captures large multi-week crypto trends with minimal fee drag.
   - *Citations:* `wade-fx-setups:p005`, `emperorbtc-stop-loss:p001`.
6. **`NX-SWING-1D-PULLBACK-SWING-V1`** (`1d`)  
   - *Hypothesis:* Multi-day (`3–8` bar) pullbacks to `1d EMA20` within established `1d` trends (`EMA20 > EMA50`, `ADX >= 20`) confirmed by candlestick rejection capture secondary swing waves at `2.5R`.
   - *Citations:* `emperorbtc-manual:p142`, `candlestick-trading-bible:p010`, `emperorbtc-stop-loss:p001`.

---

## 3. Track B Holding-Period, Cost & Validation Window Assumptions

- **Holding Period:** Maximum hold `14 days` (`84` bars on `4h`) for `4h` strategies; `35–45 days` for `1d` strategies.
- **Cost Model:** `cost-v2-20bps` (primary) and `cost-v3-30bps` (stress), **plus** explicit 8h funding carry (`1 bps` per 8h = `3 bps/day` conservative perpetual carry stress) deducted from every open swing trade.
- **Validation Windows (`36m` `4h` & `1d`):**
  - Train `18m` / Validation `9m` / OOS `9m` (strictly chronological, covering multiple market regimes including bull expansion, range consolidation, and drawdowns).
- **Sample-Size Caution for `1d`:** Because `1d` signals occur at lower frequency (~150–400 trades across 19 symbols over 36 months, with high cross-symbol correlation), `1d` variants must still satisfy `totalTrades >= 100`, `oosTrades >= 30`, and `effectiveSampleSize >= 30` without lowering any qualification threshold.
