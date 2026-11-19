# Research Candidate Failure Analysis Report

**Date:** 2026-11-19  
**Branch:** `feat/research-integrity-audit` (from `84b4652`)  
**Scope:** Stage 3 — Forensic failure investigation of `EMP-DAY-1`, `CTB-SR-PIN-ENGULF`, and `WADE-SWEEP-BMS`

---

## 1. Executive Summary

All three Phase 8 research candidates recorded in `signal_engine_staging` (`research_hypotheses`, `research_validation_runs`, `research_promotion_decisions`) received `decision = "FAILED"` (`promotion_state = "FAILED"`). None failed due to insufficient sample size or invalid data; all three failed mandatory promotion gates, though for fundamentally different underlying reasons:

| Candidate | Decision | Composite Score | Failed Mandatory Gates | Primary Root Cause |
|---|---|---|---|---|
| **EMP-DAY-1** | `FAILED` | `69.38` | `max_drawdown` (`0.4973 > 0.20`), `walk_forward_consistency` (`0.47 < 0.50`) | **Implementation defect** (broken Stoch RSI K/D cross) + **missing volatility/ranging filter** (`70.7%` trades in `ranging` chop) + **1/4 symbol concentration** (`SOLUSDT` only) |
| **CTB-SR-PIN-ENGULF** | `FAILED` | `38.86` | `overall_profit_factor` (`0.7944 < 1.0`), `max_drawdown` (`0.7324 > 0.20`), `walk_forward_consistency` (`0.31 < 0.50`) | **Poor strategy performance + transaction cost drag** (`0/4` symbols profitable, `0/5` train grid variants positive, `34.33%` of gross profit consumed by costs, `80.1%` trades in `ranging` chop) |
| **WADE-SWEEP-BMS** | `FAILED` | `38.14` | `max_drawdown` (`0.4320 > 0.20`), `walk_forward_consistency` (`0.42 < 0.50`) | **Timeframe/regime bleed on `1h`** (`PF 0.8378`, `DD 42.39%`) and **long holding duration** (`88.91h` avg, `18` consecutive losses), masking positive overall/OOS/conservative-cost edge (`PF 1.17`, `4/5` train grid positive) |

---

## 2. Common Experiment & Cost Configuration

- **Dataset (`staging_validations.json`, `2026-11-19T01:45:44Z`):**
  - Instruments: `BNBUSDT`, `BTCUSDT`, `ETHUSDT`, `SOLUSDT` (`binance_usdm` perpetuals)
  - Timeframes: `15m`, `1h` (`EMP-DAY-1`); `15m`, `1h`, `4h` (`CTB-SR-PIN-ENGULF`, `WADE-SWEEP-BMS`)
  - Recorded `datasetVersion`: `7f23515ea24e2c5a` (`dataQualityStatus: "VALID"`)
  - Chronological Split: `60%` train / `20%` validation / `20%` out-of-sample (OOS)
  - Purged Walk-Forward: `4` expanding folds per `(symbol, timeframe)` with `purgeBars = 5`, `embargoBars = 5`
- **Cost Model (`costModelVersion: "costs-v1"`, `services/research/signal_engine_research/models.py`):**
  - `optimistic`: `2` bps fee/side, `1` bps spread, `1` bps slippage, `0.5` bps funding/8h
  - `base` (primary): `5` bps fee/side, `2` bps spread, `3` bps slippage, `1` bps funding/8h
  - `conservative`: `6` bps fee/side, `4` bps spread, `6` bps slippage, `2` bps funding/8h
  - `stress`: `10` bps fee/side, `8` bps spread, `12` bps slippage, `4` bps funding/8h
- **Execution Simulation (`backtest.py:simulate`):** Next-bar open entry, `1.0%` risk per trade, `50%` TP1 at `2.0R` / `50%` TP2 at `3.0R`, conservative stop-first resolution on ambiguous bars.

---

## 3. Candidate 1: `EMP-DAY-1`

- **Name:** EmperorBTC Day Trading Strategy 1 (Fib Pivots + VWAP + Stoch RSI)
- **Strategy Key / Family / Version:** `emp-day-1` / `intraday_pivot_vwap_momentum` / `1.0.0`
- **Source References:** `TA 2.pdf`, `E90030FD-7044-435D-B9C6-EF1D906E84E6.jpeg` (`pp. 142-149`)
- **Original Hypothesis (`hypotheses.py:138-178`):** Prior UTC day Fibonacci pivots (`<= 0.35 * ATR`), close above/below daily session-anchored VWAP, and Stochastic RSI K/D crossover (without OB/OS gating). Explicitly lists `required_market_conditions: ["trending_bull", "trending_bear"]` and `disqualifying_conditions: ["ranging", "low_volatility"]`.

### Quantitative Evidence (`research_validation_runs` + `research_promotion_decisions`)

| Metric | Overall (Base) | OOS (Base) |
|---|---|---|
| Trades | `215` (153 stop, 54 target, 0 expired, 0 ambiguous) | `56` |
| Win Rate | `34.42%` | `51.79%` |
| Gross Expectancy | `+0.001777` | `+0.012463` |
| Net Expectancy | `+0.000115` | `+0.010766` |
| Profit Factor | `1.0090` | `2.0018` |
| Net Return / Sharpe | `-11.18%` / `0.0452` | `+73.17%` / `1.8336` |
| Max Drawdown | **`49.73%`** (`0.4973`) | `11.65%` |
| Avg Hold / Costs | `48.84h` / `0.3573` | — |

- **Cost Sensitivity (215 trades):** `optimistic` PF `1.0945` (net exp `+0.001146`, DD `40.34%`); `base` PF `1.0090` (`+0.000115`, DD `49.73%`); `conservative` PF `0.9446` (`-0.000747`, DD `56.48%`); `stress` PF `0.8098` (`-0.002870`, DD `69.66%`).
- **Walk-Forward:** `15/32` (`46.88%`) positive test folds (below `>= 50%` gate).
- **Parameter Sensitivity:** **Only 1 variant tested** (`variantsTested: 1`, `minRewardRisk=2, target2Multiple=3`) with train net expectancy `-0.005309`, PF `0.5683`, DD `65.74%`.
- **Cross-Symbol Breakdown (reproduced on staging candles):**
  - `SOLUSDT`: `38` trades, PF `1.9708`, net exp `+0.014263`, DD `18.81%` (only profitable symbol)
  - `BNBUSDT`: `71` trades, PF `0.6850`, net exp `-0.003418`, DD `36.35%`
  - `BTCUSDT`: `55` trades, PF `0.8496`, net exp `-0.001761`, DD `24.78%`
  - `ETHUSDT`: `51` trades, PF `0.8034`, net exp `-0.003013`, DD `33.62%`
- **Timeframe Breakdown:** `15m`: `104` trades, PF `1.1893`, DD `20.09%`; `1h`: `111` trades, PF `0.9321`, DD `49.98%`.
- **Market-Regime Breakdown:** `ranging`: `152` trades (`70.7%`), PF `0.7354`, DD `46.59%`; `low_volatility`: `10` trades, PF `0.5983`; `high_volatility`: `41` trades, PF `1.5629`; `trending_bear`: `7` trades, PF `2.3363`; `trending_bull`: `5` trades, PF `0.6668`.

### Precise Failure Diagnosis
1. **Implementation Defect (`source_strategies.py:303-306`):** `eval_emp_day_1` computes `d_now = (k_now + k_prev) / 2.0` and `d_prev = k_prev`. Because `d_prev == k_prev`, `k_prev <= d_prev` and `k_prev >= d_prev` are always `True`; the trigger reduces to `k_now > k_prev` (or `<`), i.e. any 1-bar tick in %K rather than a true %K/%D crossover.
2. **Missing Disqualifying-Condition Filter:** `ranging` and `low_volatility` are declared disqualifying conditions in `hypotheses.py`, but unimplemented in `eval_emp_day_1`. `75.3%` (`162/215`) of trades fired in ranging/low-volatility regimes and lost money.
3. **Single-Symbol & OOS Skew:** Overall PF (`1.0090`) and conservative expectancy (`-0.000747`) show no broad edge; the `69.38` composite score is an artifact of `56` OOS trades (`PF 2.0018`, heavily lifted by `SOLUSDT`) while `1h` and `3/4` symbols bled (`49.73%` max DD).
4. **Inadequate Parameter Sensitivity Grid:** `param_grid` contained only 1 entry, providing zero parameter stability evidence.

---

## 4. Candidate 2: `CTB-SR-PIN-ENGULF`

- **Name:** Candlestick Bible S/R + Trend + Pin/Engulfing
- **Strategy Key / Family / Version:** `ctb-sr-pin-engulf` / `price_action_sr_confluence` / `1.0.0`
- **Source References:** `the-candlestick-trading-bible-(KohanFx.com).pdf` (`pp. 10-120`)
- **Original Hypothesis (`hypotheses.py:38-87`):** EMA20/EMA50 trend alignment + confirmed swing S/R touch within `0.5 * ATR(14)` + Pin Bar or Engulfing candle.

### Quantitative Evidence

| Metric | Overall (Base) | OOS (Base) |
|---|---|---|
| Trades | `828` (605 stop, 216 target, 0 expired, 4 ambiguous) | `173` |
| Win Rate | `33.33%` | `41.04%` |
| Gross Expectancy | `+0.000592` | `+0.003769` |
| Net Expectancy | **`-0.001169`** | `+0.002101` |
| Profit Factor | **`0.7944`** | `1.3841` |
| Net Return / Sharpe | `-65.68%` / `-2.1175` | `+38.38%` / `1.2724` |
| Max Drawdown | **`73.24%`** (`0.7324`) | `12.54%` |
| Avg Hold / Costs | `13.58h` / `1.4584` (`34.33%` of gross profit) | — |

- **Cost Sensitivity (828 trades):** Even `optimistic` costs are negative (`PF 0.9822`, net exp `-0.000089`, DD `36.75%`); `conservative` (`PF 0.6644`, DD `87.86%`); `stress` (`PF 0.4463`, DD `98.20%`).
- **Walk-Forward:** `0.3125` (`31.25%`) in promotion decision (`14/48 = 29.17%` on current snapshot), failing `>= 50%`.
- **Parameter Sensitivity:** `0/5` train variants positive (`meanTrainExpectancy = -0.002631`, PF `0.5221`–`0.5833`, DD `72.57%`–`78.14%`).
- **Cross-Symbol Breakdown (reproduced on staging candles, 830 trades):** `0/4` symbols profitable — `BNBUSDT` (`PF 0.8013`), `BTCUSDT` (`PF 0.7623`), `ETHUSDT` (`PF 0.6757`), `SOLUSDT` (`PF 0.8805`).
- **Timeframe Breakdown:** `15m` (`378` trades, `PF 0.5006`, DD `53.71%`), `1h` (`303` trades, `PF 0.9006`), `4h` (`149` trades, `PF 0.9325`).
- **Market-Regime Breakdown:** `ranging` (`665` trades / `80.1%`, `PF 0.7186`, DD `74.27%`), `low_volatility` (`87` trades, `PF 0.4310`), `high_volatility` (`52` trades, `PF 1.6194`), `trending_bear` (`15` trades, `PF 1.5617`), `trending_bull` (`11` trades, `PF 1.1106`).

### Precise Failure Diagnosis
1. **Structural Negative Edge After Costs:** Gross expectancy (`+5.9 bps/trade`) is overwhelmed by transaction costs (`~17.6 bps/trade` average under `base`), and even `optimistic` costs fail (`PF 0.9822`).
2. **Universal Cross-Symbol & Parameter Failure:** `0/4` symbols and `0/5` parameter combinations are profitable.
3. **Over-trading in `15m` Ranging Chop:** `80.1%` of trades occur in `ranging` regimes, where `EMA20 > EMA50` whipsaws and S/R pin/engulfing patterns have a `28.3%` win rate on `15m`.

---

## 5. Candidate 3: `WADE-SWEEP-BMS`

- **Name:** Wade Liquidity Sweep + Break in Market Structure
- **Strategy Key / Family / Version:** `wade-sweep-bms` / `liquidity_sweep_market_structure` / `1.0.0`
- **Source References:** `4_5994601076114852448.pdf` (`pp. 46-118`)
- **Original Hypothesis (`hypotheses.py:88-137`):** Confirmed swing (`left=2, right=2`) liquidity sweep followed within `bmsWindow=8` bars by a Break in Market Structure close beyond the opposing swing.

### Quantitative Evidence

| Metric | Overall (Base) | OOS (Base) |
|---|---|---|
| Trades | `226` (151 stop, 66 target, 0 expired, 0 ambiguous) | `53` |
| Win Rate | `36.28%` | `43.40%` |
| Gross Expectancy | `+0.004250` | `+0.004274` |
| Net Expectancy | **`+0.002327`** | **`+0.002604`** |
| Profit Factor | **`1.1703`** | **`1.1714`** |
| Net Return / Sharpe | **`+39.96%`** / `0.8334` | `+8.92%` / `0.4154` |
| Max Drawdown | **`43.20%`** (`0.4320`) | `28.67%` |
| Avg Hold / Costs | `88.91h` / `0.4346` (`11.50%` of gross profit) | — |

- **Cost Sensitivity (226 trades):** `optimistic` PF `1.2696` (net exp `+0.003489`); `base` PF `1.1703` (`+0.002327`); **`conservative` PF `1.0839` (`+0.001204`, positive!)**; `stress` PF `0.9110` (`-0.001442`).
- **Walk-Forward:** `20/48` (`41.67%`) positive test folds (below `>= 50%` gate).
- **Parameter Sensitivity:** `4/5` (`80%`) train variants positive (`meanTrainExpectancy = +0.001874`, PF `1.1562`–`1.2336` for `bmsWindow=8..12`, `slAtrBuffer=0.2..0.35`, `swingLeftRight=2..3`). Only `bmsWindow=6` was slightly negative (`PF 0.9785`).
- **Cross-Symbol Breakdown (reproduced on staging candles, 227 trades):** `2/4` profitable — `SOLUSDT` (`56` trades, PF `1.9835`, net exp `+0.013752`), `ETHUSDT` (`46` trades, PF `1.2807`, net exp `+0.004293`), vs `BNBUSDT` (`63` trades, PF `0.6942`), `BTCUSDT` (`62` trades, PF `0.8243`).
- **Timeframe Breakdown:** **`4h`** (`36` trades, win `44.4%`, PF **`1.9272`**, net exp **`+0.018548`**, DD **`18.88%`**) and **`15m`** (`96` trades, PF `1.1959`, DD `17.07%`) are profitable, whereas **`1h`** (`95` trades, PF `0.8378`, net exp `-0.002653`, DD `42.39%`) drives the drawdown and walk-forward failure.
- **Market-Regime Breakdown:** `ranging` (`171` trades, PF `1.2508`, DD `36.57%`), `trending_bull` (`8` trades, PF `1.2795`), `high_volatility` (`31` trades, PF `1.0012`), `low_volatility` (`13` trades, PF `0.8658`), `trending_bear` (`4` trades, PF `0.8649`).

### Precise Failure Diagnosis
1. **Not a Lack of Edge — A Drawdown & Timeframe-Consistency Failure:** `WADE-SWEEP-BMS` is the **only** candidate with positive overall PF (`1.1703`), positive OOS PF (`1.1714`), positive conservative-cost expectancy (`+0.001204`), and `80%` parameter stability (`4/5` positive).
2. **`1h` Timeframe Drag + Long Hold Drawdown:** Combining `1h` (where PF is `0.8378` and DD is `42.39%`) with `15m` and `4h`, alongside an `88.91h` average holding duration and `18` consecutive losses, pushed overall max drawdown to `43.20%` (OOS `28.67%`) and pulled walk-forward consistency down to `41.67%`.
3. **24/7 Crypto vs FX Killzone Mismatch:** As noted in `hypotheses.py:124`, the source FX strategy relies on session killzones; without a timeframe/session or HTF trend filter on `1h`, `BTCUSDT`/`BNBUSDT` mid-range sweeps generate excess losing trades.
