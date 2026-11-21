# 06 — Pre-Registered Hypothesis Registry

**Registration Timestamp:** 2026-11-21 (frozen **before** running any vectorized pre-screen or `outcome-v3` evaluation)  
**Multiple-Testing Correction:** Bonferroni $\alpha = 0.05 / 6 = 0.008333$ across `6` testable orthogonal hypothesis families (`2` additional derivatives hypotheses marked `INSUFFICIENT_DATA` prior to testing).

---

## Non-Redundancy Audit vs Prior Milestone
Prior rejected hypotheses (`HYP-LIQUIDITY-SWEEP-REVERSAL`, `HYP-VOLATILITY-COMPRESSION-EXPANSION`, `HYP-FUNDING-PRICE-CONFIRMATION`) are **not** repeated. Each new hypothesis targets a distinct causal mechanism addressing the structural flaws identified in prior failures:

---

## 1. `MB-LIQUIDITY-01`: Failed Range Breakout / Acceptance-Rejection Reversal
- **Research Area:** A2/A3 (Market Microstructure & Liquidity)
- **Market Behaviour & Mechanism:** When price closes outside an established 24-bar range, breakout participants enter on confirmation. If acceptance fails and price closes back inside the range within 1–3 bars on elevated volume (`vol_z >= 0.5`), trapped breakout participants are forced to cover, driving a move back into the range.
- **Required Data:** `1h` OHLCV (`166,421` bars; `4h` diagnostic).
- **Entry Rule:** Prior bar `t-1` or `t-2` closed beyond `rolling_swing_high(24)` (or `low(24)`); current bar `t` closes strictly back inside the range with `vol_z >= 0.5` and `ATR(14)` valid.
- **Stop / Target / Hold:** Stop at failed breakout extreme `± 0.5 * ATR(14)`; Target `2.0R`; Time stop `36` bars; Cost `20 bps`.
- **Invalidation:** Sustained close back outside the failed breakout extreme.

## 2. `MB-LIQUIDITY-02`: Price-Volume Absorption & Structural Displacement
- **Research Area:** A1/A4 (Market Microstructure & Liquidity)
- **Market Behaviour & Mechanism:** Repeatedly testing a 48-bar structural level with elevated volume (`vol_z >= 0.5`) but compressed candle bodies (`|close - open| < 0.5 * ATR(14)`) indicates resting liquidity absorbing aggressive flow (classified strictly as price-volume rejection, not order-book absorption). A subsequent large displacement bar (`|close - open| >= 1.2 * ATR(14)`) closing cleanly away from the level signals exhaustion of one side and directional repricing.
- **Required Data:** `1h` OHLCV (`4h` diagnostic).
- **Entry Rule:** At least `2` of the prior `4` bars tested within `0.35 * ATR(14)` of 48-bar high/low with small body & elevated volume; bar `t` prints displacement `>= 1.2 * ATR(14)` away from the level with `vol_z >= 0.75`.
- **Stop / Target / Hold:** `1.5 * ATR(14)` stop; `2.0R` target; `36`-bar time stop; Cost `20 bps`.
- **Invalidation:** Displacement bar fully retraced past `1.5 * ATR(14)`.

## 3. `MB-VOLATILITY-01`: Volatility Shock Exhaustion & Normalization Reversion
- **Research Area:** B2/B4 (Volatility & Participation)
- **Market Behaviour & Mechanism:** Extreme 3-bar price dislocations (`|close[t-1] - close[t-4]| >= 3.0 * ATR(14)`) with climax volume (`vol_z >= 2.0`) often reflect forced liquidations or panic market orders into thin liquidity. Once the next bar stabilizes (counter-direction close with smaller range than the shock bar), mean-reversion toward `EMA(20)` captures volatility normalization.
- **Required Data:** `1h` OHLCV (`4h` diagnostic).
- **Entry Rule:** Bar `t-1` was a shock bar (`TR >= 2.2 * ATR(14)` and `vol_z >= 2.0` after `>= 3.0 * ATR(14)` 3-bar extension); bar `t` closes counter to the shock with `range[t] < range[t-1]`.
- **Stop / Target / Hold:** Stop at shock extreme `± 0.5 * ATR(14)`; `1.8R` target; `24`-bar time stop; Cost `20 bps`.
- **Invalidation:** New extreme beyond the shock bar.

## 4. `MB-VOLATILITY-02`: Breakout Acceptance & Low-Volume Retest Continuation
- **Research Area:** B1/A3 (Volatility & Participation)
- **Market Behaviour & Mechanism:** Entering directly on a 20-bar breakout bar failed (`PF 0.80`) because it buys the initial volatility spike. Requiring prior breakout acceptance (close beyond 48-bar channel aligned with `EMA(50)` within `t-6..t-2`), followed by a quiet pullback (`vol_z < 0.0` toward `EMA(20)`) and a resumption close (`close` back beyond `EMA(20)` in trend direction), filters false breakouts and improves entry location.
- **Required Data:** `1h` OHLCV (`4h` diagnostic).
- **Entry Rule:** Confirmed breakout `2..6` bars ago; pullback bar `t-1` had `vol_z < 0.0` and touched/approached `EMA(20)` without breaking `EMA(50)`; bar `t` resumes in trend direction.
- **Stop / Target / Hold:** `1.5 * ATR(14)` stop; `2.0R` target; `48`-bar time stop; Cost `20 bps`.
- **Invalidation:** Close beyond `EMA(50)` against trend.

## 5. `MB-DERIVATIVES-01`: Relative Negative Funding Extreme & Reclaim
- **Research Area:** C1 (Perpetual Futures Positioning & Funding)
- **Market Behaviour & Mechanism:** Because Binance USD-M positive funding is structurally clamped near `+1 bps`, symmetric `±4 bps` thresholds fail (`0` shorts). Instead, **relative negative funding extremes** (causal trailing 90-interval `funding_z <= -2.0` and 3-interval mean `< -0.0001`) identify crowded short/hedged positioning. Entering `LONG` only when price stabilizes and reclaims `EMA(20)` with `RSI(14) > 45` captures short-covering and carry normalization.
- **Required Data:** `1h` OHLCV + Binance `/fapi/v1/fundingRate` (`binance_funding_cache.json`).
- **Entry Rule:** Causal `merge_asof` funding `z_90 <= -2.0`, `fr_mean_3 < -0.0001`, `close > EMA(20)`, `close > open`, `RSI(14) > 45`.
- **Stop / Target / Hold:** `1.5 * ATR(14)` stop; `2.0R` target; `48`-bar time stop; Cost `20 bps`.
- **Invalidation:** Break below `1.5 * ATR(14)` stop.

## 6. `MB-CROSSMARKET-01`: Idiosyncratic Altcoin Strength in Calm BTC Regime
- **Research Area:** D (Market-Specific & Cross-Market Behaviour)
- **Market Behaviour & Mechanism:** Most altcoin moves are driven by BTC beta (`median r = 0.733`). When an altcoin exhibits strong positive idiosyncratic 24-bar return (`ret_24 - beta * btc_ret_24` or `ret_24 - btc_ret_24` z-score `>= 2.0`) with elevated volume (`vol_z >= 1.0`) and `close > EMA(50)` while BTC is calm (`|btc_ret_24| < 2.0 * btc_atr_pct`), genuine asset-specific demand is present rather than market-wide beta.
- **Required Data:** `1h` OHLCV across all `19` symbols aligned with `BTCUSDT`.
- **Entry Rule:** Non-BTC symbol `24h` excess return vs BTC has trailing `100`-bar `z >= 2.0`, `vol_z >= 1.0`, `close > EMA(50)`, and `BTCUSDT` `|24h ret| < 2.0 * ATR(14)/close`.
- **Stop / Target / Hold:** `1.5 * ATR(14)` stop; `2.0R` target; `36`-bar time stop; Cost `20 bps`.
- **Invalidation:** Loss of `1.5 * ATR(14)` from entry.

---

## Pre-Registered `INSUFFICIENT_DATA` Hypotheses
- **`MB-DERIVATIVES-02` (Open Interest & Price Behaviour):** Marked `INSUFFICIENT_DATA` — Binance `/futures/data/openInterestHist` retains only `31` days (`2026-10-22`..`2026-11-21`).
- **`MB-DERIVATIVES-03` (Liquidation Events):** Marked `INSUFFICIENT_DATA` — Binance `/fapi/v1/allForceOrders` returns `HTTP 404 Not Found`.

---

## Promotion & Qualification Gates (Unchanged, Strict)
- `totalTrades >= 100`, `oosTrades >= 30`, `effectiveSampleSize >= 30`
- `overallPf >= 1.00`, `oosPf >= 1.15`, `oosNetExpectancy > 0`
- `maxDrawdownPct <= 20%`, `walkForwardPositiveRatio >= 0.50`
- `crossSymbolConsistent = true`, parameter stability, dependence-adjusted significance ($\alpha_{\text{Bonf}} = 0.008333$), no lookahead.
