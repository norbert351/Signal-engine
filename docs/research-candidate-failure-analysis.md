# Research Candidate Failure Analysis (Stage 3)

**Date:** 2026-11-19  
**Dataset:** Staging `market_candles` (`BNBUSDT`, `BTCUSDT`, `ETHUSDT`, `SOLUSDT` on `15m` [2,909 bars, ~30d], `1h` [2,167 bars, ~90d], `4h` [1,081 bars, ~180d], `1d` [301 bars, ~301d])  
**Dataset Version:** `7f23515ea24e2c5a` (all datasets `VALID`, `0` missing/duplicate candles)  
**Cost Model:** `costs-v1` base (`fee_bps_per_side=5`, `spread_bps=2`, `slippage_bps=3`, `funding_bps_per_8h=1`)  
**Note on Reproduction:** Staging validation ran at `2026-11-19T01:45:44Z`; our read-only reproduction ran ~6h later on the live rolling candle table (`max_open=2026-11-19T07:45:00Z`). Per-symbol, per-timeframe, and per-regime breakdowns below come from the reproduced run (`phase8_repro.json`), while headline gate numbers come from the stored staging `research_validation_runs` and `research_promotion_decisions`.

---

## 1. Summary Comparison

| Metric / Gate | Required | `EMP-DAY-1` | `CTB-SR-PIN-ENGULF` | `WADE-SWEEP-BMS` |
|---|---|---|---|---|
| **Decision / State** | `RESEARCH_PASS` | `FAILED` | `FAILED` | `FAILED` |
| **Composite Score** | — | `69.38` | `38.86` | `38.14` |
| **Total Trades** | `>= 100` | `215` (PASS) | `828` (PASS) | `226` (PASS) |
| **OOS Trades** | `>= 30` | `56` (PASS) | `173` (PASS) | `53` (PASS) |
| **Overall Gross Expectancy** | — | `+0.001777` | `+0.000592` | `+0.004250` |
| **Overall Net Expectancy** | — | `+0.000115` | `-0.001169` | `+0.002327` |
| **Overall Profit Factor** | `>= 1.00` | `1.0090` (PASS) | `0.7944` (**FAIL**) | `1.1703` (PASS) |
| **OOS Net Expectancy** | `> 0` | `+0.010766` (PASS) | `+0.002101` (PASS) | `+0.002604` (PASS) |
| **OOS Profit Factor** | `>= 1.15` | `2.0018` (PASS) | `1.3841` (PASS) | `1.1714` (PASS) |
| **Max Drawdown** | `<= 0.20` | `0.4973` (**FAIL**) | `0.7324` (**FAIL**) | `0.4320` (**FAIL**) |
| **Walk-Forward Pass Ratio** | `>= 0.50` | `0.47` (`15/32`, **FAIL**) | `0.31` (`15/48`, **FAIL**) | `0.42` (`20/48`, **FAIL**) |
| **Param Sensitivity** | No isolated peak | `1/1` (**UNTESTED**) | `0/5` positive | `4/5` positive (`80%`) |
| **Conservative Cost Net Exp** | — | `-0.000747` (PF `0.9446`) | `-0.002131` (PF `0.6644`) | `+0.001204` (PF `1.0839`) |
| **Cross-Symbol Positive** | `>= 2/4` | `1/4` (**FAIL**) | `0/4` (**FAIL**) | `2/4` |

---

## 2. Candidate 1: `EMP-DAY-1` (EmperorBTC Day Trading Strategy 1)

- **Original Hypothesis (`TA 2.pdf` pp. 142–149):** Prior completed UTC day Fibonacci Pivots + Session-anchored VWAP (reset 00:00 UTC) + Stochastic RSI K/D crossover (no OB/OS gating). Supported timeframes: `15m`, `1h`. Disqualifying conditions: `ranging`, `low_volatility`.
- **Implementation (`eval_emp_day_1` in `services/research/signal_engine_research/source_strategies.py`):**
  - Checks `abs(c - pivot) <= 0.35 * ATR` (hardcoded) and `c > vwap` / `c < vwap`.
  - Computes 5-bar structural SL `+/- 0.25 * ATR` (hardcoded), 2.0R/3.0R targets.
- **Why It Failed (Root Causes):**
  1. **Excessive Drawdown (`49.73%` vs `<= 20%`) & Walk-Forward Failure (`15/32 = 46.88%` vs `>= 50%`):** Overall PF is barely breakeven (`1.0090`, net expectancy `+0.000115`), with negative compounded net return (`-8.86%` in repro) and `-20.12%` on `1h` (`PF 0.932`, `49.9%` DD).
  2. **Severe Single-Symbol Concentration (`1/4` symbols positive):** Only `SOLUSDT` is profitable (`38` trades, PF `1.969`, `+62.21%`), whereas `BNBUSDT` (PF `0.687`, `-23.44%`), `BTCUSDT` (PF `0.846`, `-11.43%`), and `ETHUSDT` (PF `0.806`, `-17.14%`) all lose money.
  3. **Missing Disqualifying Regime Filter (Implementation Gap):** `hypotheses.py` explicitly lists `ranging` and `low_volatility` as disqualifying conditions, yet `eval_emp_day_1` has **no volatility/regime filter**. Consequently, **162 of 215 trades (75.3%)** were taken in `ranging` (`152` trades, PF `0.737`, `-38.75%`) and `low_volatility` (`10` trades, PF `0.598`), destroying overall expectancy.
  4. **Stoch RSI K/D Crossover Bug (`source_strategies.py` lines 303–306):**
     ```python
     k_now = sum(stochs[-3:]) / 3.0
     k_prev = sum(stochs[-4:-1]) / 3.0
     d_now = (k_now + k_prev) / 2.0
     d_prev = k_prev
     ```
     Because `d_prev == k_prev` identically and `d_now = (k_now + k_prev)/2`, `k_prev <= d_prev and k_now > d_now` simplifies algebraically to `k_now > k_prev` — triggering on **any 1-bar uptick in %K** rather than a genuine 3-period %D crossover.
  5. **Untested Parameter Sensitivity (`1/1` grid):** `param_grid` has only 1 entry (`{"minRewardRisk": 2.0, "target2Multiple": 3.0}`), and `0.35 * ATR` / `0.25 * ATR` are hardcoded.
  6. **Cost fragility:** Turns negative under `conservative` costs (`netExp = -0.000747`, PF `0.9446`).
- **Classification:** **Implementation defects (Stoch RSI bug, missing regime/volatility filter, 1-point grid) + single-symbol/OOS concentration** (`SOLUSDT` + OOS `PF 2.00` masked `3/4` losing symbols and inflated `compositeScore` to `69.38`).

---

## 3. Candidate 2: `CTB-SR-PIN-ENGULF` (Candlestick Bible S/R + Trend + Pin/Engulfing)

- **Original Hypothesis (`the-candlestick-trading-bible` pp. 10–120):** EMA20/EMA50 trend alignment + touch of confirmed swing S/R within `0.5 * ATR(14)` + Pin Bar (`wick >= 2x body`) or Engulfing bar; SL beyond wick `+/- 0.2 * ATR`; 2R/3R targets. Timeframes: `15m`, `1h`, `4h`.
- **Why It Failed (Root Causes):**
  1. **Negative Overall Net Expectancy & Profit Factor (`-0.001169`, PF `0.7944 < 1.0`):** Overall gross expectancy is tiny (`+0.000592`), and base transaction costs (`1.4584` total = `34.33%` of gross profit, ~`17.6 bps` per trade) turn it deeply negative (`-65.68%` net return, `73.24%` max drawdown).
  2. **15m Cost-to-Edge Collapse:** `15m` generates `378/830` trades (`45.5%`) with PF `0.499` (`-53.39%` return), because tight 15m stops make fixed taker/spread/slippage costs insurmountable.
  3. **0/4 Symbols Profitable:** `BNBUSDT` (PF `0.795`), `BTCUSDT` (PF `0.760`), `ETHUSDT` (PF `0.673`), `SOLUSDT` (PF `0.873`) are all negative overall.
  4. **Regime & Walk-Forward Failure:** `665/830` trades (`80.1%`) occur in `ranging` (PF `0.713`, `-69.04%`) and `87` in `low_volatility` (PF `0.431`). Walk-forward pass rate is `31.25%` (`15/48` in staging; `13/48 = 27.08%` in repro).
  5. **Broad Parameter & Cost Failure:** `0/5` parameter grid variants are positive on train (`netExp` `-0.002577` to `-0.002710`, PF `0.5221–0.5833`). Even under `optimistic` costs, overall net expectancy remains negative (`-0.000089`, PF `0.9822`, DD `36.75%`). Underperforms `ema-trend-pullback` baseline (overall PF `1.3019`, OOS PF `2.6157`).
- **Classification:** **Poor strategy performance + structural cost-to-edge mismatch** (high-frequency ranging/15m triggers with insufficient gross edge to clear even optimistic costs).

---

## 4. Candidate 3: `WADE-SWEEP-BMS` (Wade Liquidity Sweep + Break in Market Structure)

- **Original Hypothesis (`4_5994601076114852448.pdf` pp. 46–118):** Confirmed prior swing high/low (`left=2, right=2`) -> Liquidity Sweep (wick beyond level, close back inside) -> Break in Market Structure within `bmsWindow=8` bars -> SL beyond sweep wick `+/- 0.2 * ATR` -> 2R/3R targets. Timeframes: `15m`, `1h`, `4h`.
- **Why It Failed (Root Causes):**
  1. **Excessive Drawdown (`43.20%` overall, `28.67%` OOS vs `<= 20%`):** Unfiltered 24/7 execution across all 4 symbols and 3 timeframes accumulates large drawdowns during choppy `1h` and `BNBUSDT`/`BTCUSDT` sequences.
  2. **Walk-Forward Consistency (`20/48 = 41.67%` vs `>= 50%`):** Fails the `>= 0.50` fold pass threshold.
  3. **Cross-Timeframe & Cross-Symbol Dispersion:**
     - `4h` is strongly profitable (`36` trades, PF `1.899`, netExp `+0.018133`, DD `19.6%`, `+75.11%`) and `15m` is positive (`96` trades, PF `1.205`, DD `17.1%`, `+14.84%`), but **`1h` loses money** (`95` trades, PF `0.837`, DD `42.3%`, `-27.86%`).
     - `SOLUSDT` (PF `1.982`, `+96.83%`) and `ETHUSDT` (PF `1.273`, `+15.56%`) are positive, while `BNBUSDT` (PF `0.685`, `-26.71%`) and `BTCUSDT` (PF `0.828`, `-12.97%`) lose money (`2/4` positive).
  4. **Missing HTF / Volatility Filter (`CONFLICT-SESSION-FILTER-FX-VS-CRYPTO`):** Source rules rely on FX killzones; the crypto adaptation runs 24/7 without HTF trend alignment or volatility/session filtering.
- **Strengths Observed:**
  - **Only candidate with positive net expectancy and PF > 1.0 both overall (`1.1703`) and OOS (`1.1714`) under `base` costs**, AND positive under `conservative` costs (`+0.001204`, PF `1.0839`).
  - **Strongest parameter stability:** `4/5` (`80%`) grid variants positive (`meanTrainExpectancy = +0.001874`, `std = 0.001104`, no isolated peak).
- **Classification:** **Drawdown & cross-timeframe/cross-symbol dispersion due to missing HTF/volatility filter** — structurally sound core edge (`4h` + parameter plateau + conservative-cost survival), making it the strongest candidate for a controlled follow-up experiment.
