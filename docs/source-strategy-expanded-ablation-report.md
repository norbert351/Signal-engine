# Source-Derived Strategy Expanded Ablation Report

**Date:** 2026-11-19  
**Candidates Investigated:** `CTB-SR-PIN-ENGULF`, `WADE-SWEEP-BMS`, `EMP-DAY-1`  
**Baseline Reference:** [source-rule-ablation-results.md](file:///home/deploy/Signal-engine/docs/source-rule-ablation-results.md)  
**Dataset:** Real staging candles in `signal-engine-staging-postgres` (`BTCUSDT`, `ETHUSDT`, `BNBUSDT`, `SOLUSDT` across `15m`, `1h`, `4h`, and `1d`; dataset hash `7f23515ea24e2c5a`).

---

## 1. Why Initial OOS Was Positive While Full-Sample Net Was Negative

In the earlier short-window ablation (`2.7–4.8` days, `6–17` OOS trades), `CTB-SR-PIN-ENGULF` and `WADE-SWEEP-BMS` showed positive OOS returns despite negative full-sample net returns. Expanding to **30–180 days** (`15m`/`1h`/`4h`) plus `1d` (`301` bars/symbol) isolated the exact causes:

### 1.1 `CTB-SR-PIN-ENGULF` (The Candlestick Trading Bible, pp. 10–120)
- **Full-Sample (`15m`/`1h`/`4h`, Base Costs):** 828 trades in validation run (830 in full-sample cost sweep) | Gross Return `+46.00%` (PF `1.13`) → **Net Return `-65.68%` to `-66.22%` (PF `0.7944` / `0.7918`)** | **Max DD `73.24%–73.66%`** | Ambiguous bars: `4`.
- **OOS (20% tail):** 173 trades | Win Rate `41.04%` | OOS Net PF `1.3841` | OOS Net Expectancy `+0.002101`.
- **By Timeframe:** `15m` (377 trades, PF `0.5222`, `-50.66%`), `1h` (302 trades, PF `0.8927`, `-18.92%`), `4h` (149 trades, PF `0.9411`, `-14.22%`), `1d` (39 trades, Win Rate `23.08%`, PF `0.6564`, `-35.01%`, Max DD `44.16%`).
- **By Symbol:** `BNBUSDT` (`-19.43%`), `BTCUSDT` (`-19.45%`), `ETHUSDT` (`-34.59%`), `SOLUSDT` (`-19.15%`) — `0/4` symbols positive.
- **By Regime:** `ranging` (663 trades, PF `0.7281`) and `low_volatility` (87 trades, PF `0.4310`) drove losses; `high_volatility` (52 trades, PF `1.6363`) and `trending_bear` (15 trades, PF `1.5617`) were profitable.
- **Parameter Sensitivity & Walk-Forward:** `0/5` grid variants positive in-sample (`meanTrainExpectancy = -0.002631`); `15/48` (`31.25%`) purged walk-forward OOS folds positive.
- **Baseline Comparison (OOS):** Underperformed `support-resistance-rejection` (OOS PF `1.5807`) and `ema-trend-pullback` (OOS PF `2.6157`).
- **Root Cause:** **Cost erosion + `15m` ranging whipsaws.** The recent 20% OOS tail coincided with higher-volatility directional moves, masking structural negative expectancy across full history.

### 1.2 `WADE-SWEEP-BMS` (Wade Trading Manual, pp. 46–118)
- **Full-Sample (`15m`/`1h`/`4h`, Base Costs):** 226 trades | Gross Return `+117.40%` (PF `1.34`) → **Net Return `+39.96%` to `+41.14%` (PF `1.1703` / `1.1731`)** | **Max DD `43.20%`** | Ambiguous bars: `0`.
- **OOS (20% tail):** 53 trades | Win Rate `43.40%` | OOS Net PF `1.1714` | OOS Net Expectancy `+0.002604`.
- **By Timeframe:** `15m` (96 trades, PF `1.1257`, `+8.23%`), `1h` (94 trades, PF `0.8350`, `-28.02%`), **`4h` (36 trades, PF `1.9516`, `+79.67%`)**, `1d` (15 trades, Win Rate `33.33%`, PF `0.8826`, `-29.28%`, Max DD `42.50%`).
- **By Symbol:** `SOLUSDT` (`+89.72%`, PF `1.9337`), `ETHUSDT` (`+16.47%`, PF `1.2836`), `BTCUSDT` (`-13.24%`, PF `0.8237`), `BNBUSDT` (`-26.99%`, PF `0.6862`).
- **Parameter Sensitivity & Walk-Forward:** `4/5` grid variants positive in-sample (`meanTrainExpectancy = +0.001874`, `isolatedPeakDetected = false`); `20/48` (`41.67%`) purged walk-forward OOS folds positive.
- **Root Cause:** Genuine positive expectancy on `4h` and `SOLUSDT`/`ETHUSDT`, but **excessive drawdown (`43.20% > 20%`)**, `1h` underperformance, and `<50%` walk-forward fold consistency block promotion.

### 1.3 `EMP-DAY-1` (EmperorBTC Day Trading Strategy 1, `15m` & `1h`)
- **Full-Sample (Base Costs):** 215 trades | Net Return `-11.18%` (PF `1.0090`) | **Max DD `49.73%`** | OOS (56 trades): Win Rate `51.79%`, Net PF `2.0018`, Net Expectancy `+0.010766`.
- **Root Cause:** OOS edge concentrated in `SOLUSDT` (`+56.34%`, PF `1.9012`, `1/4` symbols positive) and `high_volatility` (PF `1.5138`); `ranging` (152 trades, PF `0.7340`) suffered VWAP whipsaws.

---

## 2. Rule Traceability & Separation

All source-derived rules and explicit research assumptions (e.g., `srTouchAtr=0.5`, `slAtrBuffer=0.2` replacing FX-only fixed pip stops) remain separated in [hypotheses.py](file:///home/deploy/Signal-engine/services/research/signal_engine_research/hypotheses.py) and [source_strategies.py](file:///home/deploy/Signal-engine/services/research/signal_engine_research/source_strategies.py). None of the candidates were optimized repeatedly against the OOS partition.
