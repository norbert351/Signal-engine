# Strategy Hypothesis Validation Report

**Date:** 2026-11-19  
**Dataset:** Real completed candles in `signal-engine-staging-postgres` (`BTCUSDT`, `ETHUSDT`, `BNBUSDT`, `SOLUSDT`; `15m` = 2,879 bars/sym [30d], `1h` = 2,159 bars/sym [90d], `4h` = 1,079 bars/sym [180d]; Forex/Gold = 0 candles).  
**Cost Model:** `costs-v1` (`base`: fee 5bps/side, spread 2bps, slippage 3bps, funding 1bps/8h).

---

## 1. Resolution of Initial OOS vs. Full-Sample Paradox

In the earlier short-window ablation (`docs/source-rule-ablation-results.md`, 2.7–4.8 days, 6–17 OOS trades), `CTB-SR-PIN-ENGULF` and `WADE-SWEEP-BMS` showed slightly positive OOS returns while full-sample net returns were negative. Expanding the history to **30–180 days** (24,468+ new staging candles) revealed the exact drivers:

### 1.1 `CTB-SR-PIN-ENGULF` (Candlestick Bible S/R + Trend + Pin/Engulfing)
- **Overall:** 828 trades | Win Rate 33.33% | Gross PF 1.1304 (+47.82%) | **Net PF 0.7944 (-65.68%)** | **Max DD 73.24%** | Ambiguous bars: 4
- **OOS (20% tail):** 173 trades | Win Rate 41.04% | OOS Net PF 1.3841 | OOS Net Expectancy +0.002101
- **Timeframe Breakdown:** `15m` (377 trades, PF 0.5222, -50.66%), `1h` (302 trades, PF 0.8927, -18.92%), `4h` (149 trades, PF 0.9411, -14.22%)
- **Symbol Breakdown:** `BNBUSDT` (-19.43%), `BTCUSDT` (-19.45%), `ETHUSDT` (-34.59%), `SOLUSDT` (-19.15%) — **0/4 symbols positive overall**.
- **Regime Breakdown:** `ranging` (663 trades, PF 0.7281) and `low_volatility` (87 trades, PF 0.4310) caused the losses; `high_volatility` (52 trades, PF 1.6363) and `trending_bear` (15 trades, PF 1.5617) were profitable.
- **Parameter Sensitivity:** 0/5 grid variants positive in-sample (`meanTrainExpectancy = -0.002631`).
- **Purged Walk-Forward:** 15/48 OOS folds positive (31.25%).
- **Baseline Comparison (OOS):** Underperformed `support-resistance-rejection` (OOS PF 1.5807) and `ema-trend-pullback` (OOS PF 2.6157).
- **Diagnosis:** **Cost erosion + ranging whipsaws on 15m.** The OOS window coincided with higher-volatility directional moves, masking structural negative expectancy across full history.

### 1.2 `WADE-SWEEP-BMS` (Liquidity Sweep + Break in Market Structure)
- **Overall:** 226 trades | Win Rate 36.28% | Gross PF 1.3407 (+115.56%) | **Net PF 1.1703 (+39.96%)** | **Max DD 43.20%** | Ambiguous bars: 0
- **OOS (20% tail):** 53 trades | Win Rate 43.40% | OOS Net PF 1.1714 | OOS Net Expectancy +0.002604
- **Timeframe Breakdown:** `15m` (96 trades, PF 1.1257, +8.23%), `1h` (94 trades, PF 0.8350, -28.02%), `4h` (36 trades, PF 1.9516, +79.67%)
- **Symbol Breakdown:** `SOLUSDT` (+89.72%, PF 1.9337), `ETHUSDT` (+16.47%, PF 1.2836), `BTCUSDT` (-13.24%, PF 0.8237), `BNBUSDT` (-26.99%, PF 0.6862).
- **Parameter Sensitivity:** 4/5 grid variants positive in-sample (`meanTrainExpectancy = +0.001874`, `isolatedPeakDetected = false`).
- **Purged Walk-Forward:** 20/48 OOS folds positive (41.67%, below 50% gate).
- **Diagnosis:** Genuine positive expectancy on `4h` and `SOLUSDT`/`ETHUSDT`, but **excessive drawdown (43.20% > 20%)**, `1h` underperformance, and `<50%` walk-forward fold consistency prevent promotion.

### 1.3 `EMP-DAY-1` (Fib Pivots + Session VWAP + Stoch RSI, `15m` & `1h`)
- **Overall:** 215 trades | Win Rate 34.42% | Gross PF 1.1521 (+27.34%) | **Net PF 1.0090 (-11.18%)** | **Max DD 49.73%**
- **OOS (20% tail):** 56 trades | Win Rate 51.79% | OOS Net PF 2.0018 | OOS Net Expectancy +0.010766
- **Diagnosis:** Strong OOS driven by `SOLUSDT` (+56.34%, PF 1.9012) and `high_volatility` (PF 1.5138), while `BNBUSDT`, `BTCUSDT`, `ETHUSDT` were all negative (`1/4` symbols positive) and `ranging` (152 trades, PF 0.7340) suffered VWAP whipsaws.
