# WADE-SWEEP-BMS Corrected Seven-Experiment Comparison

**Branch:** `fix/backtesting-portfolio-integrity`  
**Research Job ID:** `wade-sweep-v2-corrected`  
**Configuration Hash:** `e4bb3eb79851ab494f84277580166d03861a44c7988df49579a6ecb6c5a13c45`  
**Backtest Engine Version:** `2.0.0-portfolio-integrity`  
**Cost Model Version:** `costs-v1` (`base`: 5 bps fee/side, 2 bps spread, 3 bps slippage, 1 bps funding/8h)  
**Dataset:** `staging_candles_42465.json` (`42,465` candles, SHA-256 `f42b6b7339200ca1ca3dd6d165dc2c8354637ab4fd589da108f8cf706519a46c`, `2026-01-22T00:00:00Z` to `2026-11-19T08:44:00Z`)  
**Symbols:** `BNBUSDT`, `BTCUSDT`, `ETHUSDT`, `SOLUSDT`  
**Signal Timeframes:** `15m`, `1h`, `4h` (with `4h` / `1d` higher-timeframe trend streams)  
**Default Parameters (`WADE-SWEEP-BMS`):** `bmsWindow=8`, `slAtrBuffer=0.2`, `swingLeftRight=2`, `minRewardRisk=2.0`, `target2Multiple=3.0`

---

## 1. Job Recovery & Configuration Verification

- **Job Recovery:** Detached job `wade-sweep-v2-corrected` executed all 7 variants sequentially inside `signal-engine-staging-research:local` from `2026-11-19T22:44:51Z` through `2026-11-20T02:29:50Z` and wrote `wade_v2_corrected_results.json` (`84,146` bytes) with all 7 experiment records. Host-side `job_runner.py` failed during final JSON publication (`PermissionError`) because the container wrote the output file with `root:root` `0600` permissions; ownership was restored to `deploy:deploy` without re-running or duplicating the job.
- **Modification Verification:** All 7 variants were verified against [run_wade_corrected_sweep.py](file:///home/deploy/Signal-engine/scripts/run_wade_corrected_sweep.py):

| Experiment ID | Hypothesis ID | Config Version | Intended Modification | Verified Application | Status |
|---|---|---|---|---|---|
| `EXP-WADE-V2-BASE` | `WADE-SWEEP-BMS` | `2.0.0` | Original WADE baseline (`risk_fraction=0.01`) | `227` trades, `avg_rf=0.01`, `max_rf=0.01` | VALID |
| `EXP-WADE-V2-H1` | `WADE-SWEEP-BMS-H1-VOLSIZE` | `2.1.0-volsize` | ATR%-scaled `risk_fraction` (`0.4x–1.2x` of `0.01`) | `227` trades, `avg_rf=0.009249`, `max_rf=0.012`, unsized invariant | VALID |
| `EXP-WADE-V2-H2` | `WADE-SWEEP-BMS-H2-DDLIMIT` | `2.2.0-ddlimit` | Realized-DD throttle (`>=10%` -> `0.50x`, `>=15%` -> `0.25x`) | `227` trades, `avg_rf=0.005022`, `max_agg_risk=0.08`, unsized invariant | VALID |
| `EXP-WADE-V2-H3` | `WADE-SWEEP-BMS-H3-HTFREGIME` | `2.3.0-htfregime` | HTF `EMA20 > EMA50` (long) / `<` (short) at `close_ts <= sig_close_ms` | `192` trades (filtered 35 counter-HTF setups) | VALID |
| `EXP-WADE-V2-H4` | `WADE-SWEEP-BMS-H4-ANTIOVERLAP` | `2.4.0-antioverlap` | `max_per_sym=1`, `max_same_dir=2` at `entry_time` | `121` trades, `max_sym_conc=1`, `max_same_dir=2`, `max_conc=4` | VALID |
| `EXP-WADE-V2-H5` | `WADE-SWEEP-BMS-H5-SESSION` | `2.5.0-session` | Exclude `08:00–17:00 UTC` signal bars | `193` trades (filtered 34 London/NY-open setups) | VALID |
| `EXP-WADE-V2-H6` | `WADE-SWEEP-BMS-H6-STOPVOL` | `2.6.0-stopvol` | Require `atr_pct >= 0.004` and `stop_dist_pct >= 0.008` | `170` trades, `max_implied_lev` dropped `3.4694` -> `1.2312` | VALID |

---

## 2. Strategy Performance Comparison (Overall, `base` Cost Model)

| Experiment | Trades | Win / Loss | Win Rate | Unsized Gross Exp | Unsized Net Exp | Unsized PF | Unsized Net Ret | Sized Gross Exp | Sized Net Exp | Sized PF | Sized Comp Ret | Cum R |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `BASE` | 227 | 83 / 144 | 36.56% | +0.004338 | +0.002415 | 1.1782 | +43.15% | +0.001523 | +0.000094 | 1.0132 | -1.31% | +2.14R |
| `H1` (`VOLSIZE`) | 227 | 83 / 144 | 36.56% | +0.004338 | +0.002415 | 1.1782 | +43.15% | +0.001528 | +0.000015 | 1.0023 | -3.09% | +2.14R |
| `H2` (`DDLIMIT`) | 227 | 83 / 144 | 36.56% | +0.004338 | +0.002415 | 1.1782 | +43.15% | +0.000456 | -0.000185 | 0.9483 | -4.95% | +2.14R |
| `H3` (`HTFREGIME`) | 192 | 79 / 113 | 41.15% | +0.005317 | +0.003627 | 1.3205 | +77.88% | +0.002529 | +0.000991 | 1.1469 | +12.83% | +19.02R |
| `H4` (`ANTIOVERLAP`) | 121 | 41 / 80 | 33.88% | +0.002122 | +0.000168 | 1.0114 | -7.94% | +0.000545 | -0.000903 | 0.8790 | -11.20% | -10.93R |
| `H5` (`SESSION`) | 193 | 78 / 115 | 40.41% | +0.005946 | +0.003910 | 1.3077 | +80.58% | +0.002227 | +0.000765 | 1.1152 | +10.91% | +14.77R |
| `H6` (`STOPVOL`) | 170 | 61 / 109 | 35.88% | +0.004178 | +0.002222 | 1.1328 | +21.44% | +0.000978 | +0.000041 | 1.0060 | -1.56% | +0.70R |

**Key Observation:** Under corrected position-sized accounting, `BASE` drops from `unsized PF = 1.1782` (`+43.15%`) to `sized PF = 1.0132` (`compounded_return = -1.31%`, `+2.14R` over 227 trades). Volatility-adjusted sizing (`H1`) and drawdown throttling (`H2`) both **degrade** position-sized expectancy (`+0.000015` and `-0.000185`) relative to `BASE` (`+0.000094`). Only `H3` (`+12.83%`) and `H5` (`+10.91%`) achieve positive compounded portfolio return, but both still suffer ~25–30% portfolio drawdowns and fail mandatory promotion gates.

---

## 3. Cost Sensitivity Across All Seven Variants (Position-Sized)

| Experiment | Optimistic PF / Exp / DD | Base PF / Exp / DD | Conservative PF / Exp / DD | Stress PF / Exp / DD |
|---|---|---|---|---|
| `BASE` | 1.1469 / +0.000967 / 20.44% | 1.0132 / +0.000094 / 29.82% | 0.9085 / -0.000702 / 40.22% | 0.7106 / -0.002611 / 59.79% |
| `H1` | 1.1519 / +0.000942 / 20.51% | 1.0023 / +0.000015 / 29.50% | 0.8889 / -0.000817 / 38.84% | 0.6778 / -0.002822 / 60.07% |
| `H2` | 1.0286 / +0.000107 / 18.26% | 0.9483 / -0.000185 / 20.20% | 0.8995 / -0.000354 / 22.24% | 0.7433 / -0.000875 / 29.19% |
| `H3` | 1.3145 / +0.001938 / 22.05% | 1.1469 / +0.000991 / 29.60% | 1.0224 / +0.000163 / 36.37% | 0.7881 / -0.001847 / 54.07% |
| `H4` | 0.9972 / -0.000019 / 20.12% | 0.8790 / -0.000903 / 24.92% | 0.7859 / -0.001710 / 29.38% | 0.6089 / -0.003645 / 43.30% |
| `H5` | 1.2687 / +0.001653 / 18.31% | 1.1152 / +0.000765 / 25.64% | 0.9903 / -0.000069 / 32.51% | 0.7546 / -0.002050 / 48.86% |
| `H6` | 1.0944 / +0.000612 / 23.60% | 1.0060 / +0.000041 / 29.04% | 0.9322 / -0.000487 / 33.90% | 0.7840 / -0.001747 / 44.32% |

Under `conservative` costs (`6 bps` fee/side, `4 bps` spread, `6 bps` slippage), **6 of 7** variants turn net negative; only `H3` remains marginally above breakeven (`PF = 1.0224`, `DD = 36.37%`), while `H5` drops to `PF = 0.9903`.
