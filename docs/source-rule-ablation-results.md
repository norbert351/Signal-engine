# Source Rule Ablation Results (Isolated Research Only)

> **Safety Notice:** All simulations were executed offline in isolation using `signal_engine_research.backtest.simulate()` and `chronological_split()`. No strategy was enabled or approved; `tradingExecution=false` and all DB strategy configs remain `enabled=false, approved=false`.

---

## 1. Experiment Setup

- **Dataset:** Real completed historical candles from `signal_engine_staging.market_candles` across 4 crypto perpetuals (`BTCUSDT`, `ETHUSDT`, `SOLUSDT`, `BNBUSDT`) on `5m` (788 bars/symbol, ~2.7 days) and `15m` (462 bars/symbol, ~4.8 days).
- **Cost Model (`signal_engine_research.models.CostModel`):**
  - `fee_bps_per_side = 5` (0.05% per side)
  - `slippage_bps = 3` (0.03%)
  - `spread_bps = 2` (0.02%)
  - `funding_bps_per_8h = 1`
- **Execution & Causality Rules:** Next-bar open fill, stop-first ambiguous bar resolution, `1%` risk fraction per trade, `2:1` R:R target, strictly completed candles, prior completed UTC day pivots (zero lookahead), and `chronological_split()` for out-of-sample (`OOS`) evaluation.

---

## 2. Aggregate Results (8 Symbol × Timeframe Pairs)

| Strategy / Ablation Variant | Total Trades | Win Rate | Aggregate Net Return (Sum) | OOS Trades | Aggregate OOS Net Return (Sum) |
|---|---:|---:|---:|---:|---:|
| `baseline:support-resistance-rejection` (v1) | 129 | 18.6% | -0.5941 | 17 | -0.0466 |
| `baseline:market-structure-continuation` (v1) | 95 | 20.0% | -0.6552 | 33 | -0.0391 |
| `ablation:EMP-DAY-1` (Pivot + Session VWAP + Stoch RSI) | 42 | 16.7% | -0.3374 | 6 | -0.0526 |
| `ablation:CTB-SR-PIN-ENGULF` (S/R + EMA20/50 + Pin/Engulfing) | 45 | 24.4% | -0.1463 | 7 | +0.0092 |
| `ablation:WADE-SWEEP-BMS` (Liquidity Sweep + BMS + ATR SL) | 46 | 26.1% | -0.2416 | 17 | +0.0256 |

---

## 3. Honest Interpretation & Recommendations

1. **Higher Selectivity & OOS Improvement (`CTB-SR-PIN-ENGULF` and `WADE-SWEEP-BMS`):** Both source-grounded ablations reduced trade count by ~50–65% compared to the v1 baselines, improved win rate (`24.4%` and `26.1%` vs `18.6%–20.0%`), reduced aggregate net loss, and achieved slightly positive aggregate OOS returns (`+0.0092` and `+0.0256`).
2. **Insufficient Sample & Negative Full-Sample Net Return:** Because the staging `5m`/`15m` history spans only ~2.7–4.8 days (6–17 OOS trades per variant) and all variants posted negative full-sample net returns after realistic taker+slippage+spread+funding costs, **no variant is statistically validated for activation**.
3. **Why `EMP-DAY-1` Underperformed in Raw Form:** `TA 2.pdf` p. 145–148 warns against choppy compression around VWAP; without a volatility/chop filter and longer multi-week intraday history, raw 3-condition crossovers suffer whipsaws.
4. **Next Research Steps (Offline Only):** Backfill 90+ days of `5m`/`15m` candles in staging before running walk-forward parameter stability tests on `CTB-SR-PIN-ENGULF` and `WADE-SWEEP-BMS`.
