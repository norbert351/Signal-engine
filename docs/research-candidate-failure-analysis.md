# Research Candidate Failure Analysis

**Date:** 2026-11-19  
**Scope:** `CTB-SR-PIN-ENGULF`, `EMP-DAY-1`, `WADE-SWEEP-BMS`  
**Evidence Sources:** Staging API (`GET /api/v1/research/candidates`), [hypotheses.py](file:///home/deploy/Signal-engine/services/research/signal_engine_research/hypotheses.py), [source_strategies.py](file:///home/deploy/Signal-engine/services/research/signal_engine_research/source_strategies.py), and full breakdown reproduction via `validate_hypothesis()` on exported staging `market_candles`.

---

## 1. Summary Comparison (Stored Staging Evidence vs. Reproduction)

| Candidate | Overall Trades | Overall PF | Overall Net Exp | Max DD | OOS Trades | OOS PF | OOS Net Exp | WF Positive Ratio | Param Neighbors Positive | Gate Decision (Score) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
| `CTB-SR-PIN-ENGULF` | 828 (830 repro) | 0.7944 | -0.001169 | 73.24% | 173 (172 repro) | 1.3841 | +0.002101 | 0.3125 (15/48; 13/48 repro) | 0/5 (0%) | `FAILED` (38.86) |
| `EMP-DAY-1` | 215 (215 repro) | 1.0090 | +0.000115 | 49.73% | 56 (59 repro) | 2.0018 | +0.010766 | 0.4688 (15/32) | 0/1 (0%)* | `FAILED` (69.38) |
| `WADE-SWEEP-BMS` | 226 (227 repro) | 1.1703 | +0.002327 | 43.20% | 53 (52 repro) | 1.1714 (1.1424 repro) | +0.002604 | 0.4167 (20/48) | 4/5 (80%) | `FAILED` (38.14) |

\* `EMP-DAY-1` `param_grid` contained only 1 configuration (`variantsTested = 1`), so parameter stability was not actually tested.

All datasets passed integrity checks (`dataQualityStatus = "VALID"`, `datasetVersion` = `7f23515ea24e2c5a` at original run, `c4fdddee859adea7` at reproduction). **None of the failures were caused by invalid data or insufficient sample size.**

---

## 2. Candidate 1: `CTB-SR-PIN-ENGULF`

- **Original Hypothesis:** Candlestick Trading Bible (`pp. 10-120`): trend alignment (`EMA20` vs `EMA50`), touch of confirmed swing S/R within `0.5 * ATR(14)`, and Pin Bar or Engulfing trigger; `2.0R` (50%) / `3.0R` (50%) targets.
- **Implementation ([eval_ctb_sr_pin_engulf](file:///home/deploy/Signal-engine/services/research/signal_engine_research/source_strategies.py#L60-L153)):** Uses `EMA20 > EMA50` on the **entry** timeframe (not higher timeframe), scans last 60 bars for `left=2, right=2` swings, and triggers on pin bar (`wick >= 2.0 * body`) or engulfing candle.
- **Cost & Expectancy:**
  - Gross expectancy: `+0.000592` (+5.9 bps); Net expectancy (base costs: 5 bps fee/side, 2 bps spread, 3 bps slippage, 1 bps/8h funding): `-0.001169` (-11.7 bps).
  - Cost-to-gross-profit ratio: `34.33%`. Fails under all 4 cost scenarios (`optimistic` PF `0.9822`, `base` PF `0.7944`, `conservative` PF `0.6644`, `stress` PF `0.4463`).
- **Breakdown Analysis (Reproduced):**
  - **Cross-symbol:** `0 / 4` symbols positive (`BNBUSDT -0.00107`, `BTCUSDT -0.00107`, `ETHUSDT -0.00195`, `SOLUSDT -0.00089`).
  - **Timeframe:** `15m` (`378` trades, PF `0.500`, DD `53.8%`), `1h` (`303` trades, PF `0.899`), `4h` (`149` trades, PF `0.922`).
  - **Regime:** `665 / 830` trades (`80.1%`) occurred in `ranging` (`PF 0.714`, net exp `-0.00165`, DD `74.6%`); `low_volatility` (`87` trades, PF `0.431`). Only `high_volatility` (`52` trades, PF `1.620`) was positive.
  - **Parameter Sensitivity:** `0 / 5` variants positive on train (`meanTrainExpectancy = -0.002631`).
  - **Baselines:** Underperformed both `ema-trend-pullback` (overall PF `1.302`) and `support-resistance-rejection` (overall PF `0.980`).
- **Failed Promotion Requirements:**
  1. `overall_profit_factor` (`0.7944 < 1.0`)
  2. `max_drawdown` (`0.7324 > 0.20`)
  3. `walk_forward_consistency` (`0.31 < 0.50`)
  4. `CROSS_SYMBOL_INCONSISTENCY` (`0/4` symbols positive)
- **Root Cause:** **Poor strategy performance & cost erosion.** Entry-timeframe EMA + 2-bar swing S/R generates high-frequency signals in ranging/low-volatility chop where gross edge (+5.9 bps) is smaller than round-trip trading costs.

---

## 3. Candidate 2: `EMP-DAY-1`

- **Original Hypothesis:** EmperorBTC Day Trading Strategy 1 (`TA 2.pdf pp. 142-149`): prior UTC day Fibonacci pivots (`<= 0.35 * ATR`), session-anchored VWAP, and Stoch RSI K/D cross (ignoring OB/OS) on `15m` and `1h`.
- **Implementation ([eval_emp_day_1](file:///home/deploy/Signal-engine/services/research/signal_engine_research/source_strategies.py#L239-L345)):** Computes UTC daily Fib pivots and daily VWAP accurately without lookahead, but has **no volatility or regime filter** despite `ranging` and `low_volatility` being listed as `disqualifying_conditions` in `hypotheses.py`.
- **Cost & Expectancy:**
  - Overall: `215` trades, PF `1.0090`, gross exp `+0.001855`, net exp `+0.000115`, net return `-11.18%`, maxDD `49.73%`.
  - OOS: `56` trades, PF `2.0018`, net exp `+0.010766`, maxDD `11.65%`.
  - Train expectancy was `-0.005309`, showing severe **train-to-OOS divergence**.
  - Fails under `conservative` costs (`PF 0.9446`, net exp `-0.000747`).
- **Breakdown Analysis (Reproduced):**
  - **Cross-symbol:** Only `1 / 4` symbols positive (`SOLUSDT`: 38 trades, PF `1.955`, net exp `+0.01403`). `BNBUSDT` (`-0.00340`), `BTCUSDT` (`-0.00176`), and `ETHUSDT` (`-0.00300`) were all negative.
  - **Direction:** `LONG` (`102` trades, PF `0.507`, net exp `-0.00631`, DD `55.8%`) vs `SHORT` (`113` trades, PF `1.474`, net exp `+0.00607`, DD `21.8%`).
  - **Regime:** `152 / 215` trades (`70.7%`) occurred in `ranging` (`PF 0.733`, net exp `-0.00299`, DD `46.8%`).
  - **Parameter Sensitivity:** `param_grid` only had **1** configuration (`variantsTested = 1`), leaving parameter sensitivity untested.
- **Failed Promotion Requirements:**
  1. `max_drawdown` (`0.4973 > 0.20`)
  2. `walk_forward_consistency` (`0.47 < 0.50`)
  3. `CROSS_SYMBOL_INCONSISTENCY` (`1/4` symbols positive)
- **Root Cause:** **Implementation gap (missing disqualifying-regime filter) + single-symbol/short-side concentration + untested parameter grid.** The high composite score (`69.38`) is an artifact of 56 favorable OOS short trades in `SOLUSDT`/downtrending sessions, masking negative training expectancy (`-0.005309`) and `-11.18%` overall net return.

---

## 4. Candidate 3: `WADE-SWEEP-BMS`

- **Original Hypothesis:** Wade FX Setups (`pp. 46-118`): confirmed swing (`left=2, right=2`) liquidity sweep followed by Break in Market Structure (BMS) within `bmsWindow` (`8` bars); `slAtrBuffer = 0.2`, `2.0R`/`3.0R` targets.
- **Implementation ([eval_wade_sweep_bms](file:///home/deploy/Signal-engine/services/research/signal_engine_research/source_strategies.py#L156-L236)):** Zero-lookahead swing detection, sweep + BMS check. Does **not** include any higher-timeframe trend filter or FX session filter (noted in `known_limitations` as `CONFLICT-SESSION-FILTER-FX-VS-CRYPTO`).
- **Cost & Expectancy:**
  - Overall: `226` trades, PF `1.1703`, gross exp `+0.004250`, net exp `+0.002327` (+23.3 bps), net return `+39.96%`, maxDD `43.20%`.
  - OOS: `53` trades, PF `1.1714` (`1.1424` in repro, below `1.15` threshold), net exp `+0.002604`, OOS maxDD `28.67%`.
  - **Cost Resilience:** Positive across `optimistic` (`PF 1.2696`), `base` (`PF 1.1703`), and `conservative` (`PF 1.0839`, net exp `+0.001204`); only negative in `stress` (`PF 0.9110`).
- **Breakdown Analysis (Reproduced):**
  - **Cross-symbol:** `2 / 4` positive: `SOLUSDT` (PF `1.972`, net exp `+0.01359`) and `ETHUSDT` (PF `1.269`, net exp `+0.00416`); `BNBUSDT` (PF `0.684`) and `BTCUSDT` (PF `0.825`) negative.
  - **Timeframe:** `4h` is strong (`36` trades, PF `1.899`, net exp `+0.01813`, DD `19.6%`); `15m` is positive (`96` trades, PF `1.187`, DD `17.1%`); `1h` drags the portfolio (`95` trades, PF `0.837`, net exp `-0.00267`, DD `42.3%`).
  - **Direction:** `SHORT` (`105` trades, PF `1.893`, net exp `+0.00955`, DD `13.6%`) vs `LONG` (`122` trades, PF `0.768`, net exp `-0.00372`, DD `60.5%`).
  - **Parameter Sensitivity:** `4 / 5` (`80%`) neighbors positive on train (`meanTrainExpectancy = +0.001874`, `std = 0.001104`).
- **Failed Promotion Requirements:**
  1. `max_drawdown` (`0.4320 > 0.20`)
  2. `walk_forward_consistency` (`0.42 < 0.50`)
- **Root Cause:** **Unfiltered counter-trend `LONG` entries (`DD 60.5%`) and `1h` noise (`PF 0.837`)**, causing excessive drawdown and sub-50% walk-forward consistency despite genuine structural edge and parameter stability.
