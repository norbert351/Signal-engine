# Phase 4: Pre-Registered Alpha Hypotheses

All hypotheses below were pre-registered **before** executing vectorized screening on `extended-crypto-19-v2` (`304,304` candles). Multiple testing across the 3 orthogonal hypothesis families uses Bonferroni-corrected $\alpha = 0.05 / 3 = 0.016667$.

## 1. `HYP-LIQUIDITY-SWEEP-REVERSAL` (Hypothesis A)
- **Economic Mechanism:** Stop-hunt / liquidity sweep reversals occur when price briefly pierces a prior 24-bar swing high or low on elevated volume ($\text{vol } z \ge 1.0$), triggers resting stops, and immediately closes back inside the range with a rejection wick ($\ge 35\%$ of bar range). Trapped breakout participants fuel mean-reversion toward the opposite side of the range.
- **Primary Timeframe:** `1h` (also diagnostics on `15m`, `4h`)
- **Stop / Target:** Sweep extreme $\pm 0.35 \cdot \text{ATR}(14)$, fixed `2.0R` target, `36`-bar time stop, `20 bps` round-trip cost.

## 2. `HYP-VOLATILITY-COMPRESSION-EXPANSION` (Hypothesis B)
- **Economic Mechanism:** Extended volatility compression (Bollinger BandWidth in the bottom 20th percentile of the trailing 100 bars for $\ge 3$ consecutive bars) precedes directional expansion when a volume-confirmed ($\text{vol } z \ge 1.0$) 20-bar channel breakout aligns with the `EMA(50)` trend.
- **Primary Timeframe:** `1h` (also diagnostics on `4h`)
- **Stop / Target:** `1.5 * ATR(14)` stop, fixed `2.2R` target, `48`-bar time stop, `20 bps` round-trip cost.

## 3. `HYP-FUNDING-PRICE-CONFIRMATION` (Hypothesis C)
- **Economic Mechanism:** Crowded perpetual futures positioning (extreme funding rate $\ge +0.0004$ or $\le -0.0004$ per 8h interval) creates asymmetric liquidation/squeeze risk, but only when price structure confirms reversal (`close` crosses `EMA(20)` in the counter-crowd direction with $\text{vol } z \ge 0.5$).
- **Data Requirement:** Public Binance USD-M `/fapi/v1/fundingRate` history covering `[minOpenMs, maxCloseMs]` (`2025-09-27` to `2026-11-20`). If coverage is incomplete or unavailable, classify explicitly as `INSUFFICIENT_DATA` — never fabricate funding data.
- **Primary Timeframe:** `1h`
- **Stop / Target:** `1.5 * ATR(14)` stop, fixed `2.0R` target, `48`-bar time stop, `20 bps` round-trip cost.
