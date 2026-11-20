# WADE-SWEEP-BMS H5 Conditional Performance Analysis

**Date:** 2026-11-20  
**Branch:** `research/wade-conditional-edge-validation`  
**Research Job ID:** `wade-cond-val-v1`  
**Engine:** `2.0.0-portfolio-integrity` | **Cost Model:** `costs-v1` (`base`: 5 bps fee/side, 2 bps spread, 3 bps slippage, 1 bps funding/8h)  
**Dataset:** `staging_candles_42465.json` (`42,465` candles, SHA-256 `f42b6b7339200ca1ca3dd6d165dc2c8354637ab4fd589da108f8cf706519a46c`, `2026-01-22T00:00:00Z` to `2026-11-19T08:44:00Z`)  
**Control Experiment:** `EXP-WADE-V2-H5` (`WADE-SWEEP-BMS-H5-SESSION`, config hash `ea2ea763449b8fb6...`)

---

## 1. Stage 1 Evidence Verification

Before analyzing `H5`, the frozen dataset and all seven prior corrected experiments (`EXP-WADE-V2-BASE` and `EXP-WADE-V2-H1` through `EXP-WADE-V2-H6` from job `wade-sweep-v2-corrected`) were verified intact and unmodified:

- **Dataset Integrity:** `staging_candles_42465.json` verified at `42,465` candles across `BNBUSDT`, `BTCUSDT`, `ETHUSDT`, and `SOLUSDT` (`1m`, `5m`, `15m`, `1h`, `4h`, `1d`) with exact SHA-256 `f42b6b7339200ca1ca3dd6d165dc2c8354637ab4fd589da108f8cf706519a46c`.
- **Control Reproduction (`EXP-WADE-V2-H5`):** Re-executed on `2.0.0-portfolio-integrity` (`costs-v1` `base`), reproducing `193` trades (`78W / 115L`, `40.41%` WR), `unsized_PF = 1.3077`, `sized_PF = 1.1152`, `sized_net_exp = +0.000765`, `comp_ret = +10.91%`, `cumR = +14.767R`, `max_dd = 25.64%`, `OOS = 43 trades` (`sized_PF = 1.4450`), `WF = 3/4`.
- **Baseline Reproduction (`EXP-WADE-V2-BASE`):** Reproduced `227` trades (`83W / 144L`, `36.56%` WR), `sized_PF = 1.0132`, `sized_net_exp = +0.000094`, `comp_ret = -1.31%`, `cumR = +2.1397R`, `max_dd = 29.82%`, `OOS = 52 trades` (`sized_PF = 1.1846`), `WF = 2/4`.
- **Historical Preservation:** All seven prior experiment records in [wade-corrected-seven-experiment-comparison.md](file:///home/deploy/Signal-engine/docs/wade-corrected-seven-experiment-comparison.md) remain untouched.

---

## 2. Stage 2 Deep H5 Subgroup Analysis (10 Dimensions)

Note: Overall `H5` has `193` trades (`43` OOS trades when simulated on the isolated OOS segment; `33` OOS-tagged trades inside the full-stream subgroup mapper due to boundary-spanning positions).

### 2.1 By Symbol

| Symbol | Trades | Win Rate | Sized Net Exp | Sized PF | Sized Comp Ret | Sized Max DD | Unsized PF | Cum R | OOS Trades / PF / Ret |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---|
| `BNBUSDT` | 47 | 38.30% | -0.000090 | 0.9868 | -1.07% | 7.93% | 0.9619 | -0.42R | 10 / 1.8175 / +3.46% |
| `BTCUSDT` | 51 | 37.25% | -0.001067 | 0.8527 | -5.84% | 12.28% | 0.8172 | -5.44R | 8 / 0.6712 / -1.85% |
| `ETHUSDT` | 47 | 42.55% | +0.001535 | 1.2448 | +6.86% | 7.07% | 1.1208 | +7.21R | 8 / 2.3739 / +4.39% |
| `SOLUSDT` | 48 | 43.75% | +0.002795 | 1.4506 | +13.30% | 9.19% | 2.3075 | +13.42R | 7 / 2.9774 / +5.41% |

**Finding:** `H5` is **not** broadly profitable across instruments: `BTCUSDT` (`-5.84%`, `PF=0.8527`) and `BNBUSDT` (`-1.07%`, `PF=0.9868`) lose money overall, while `SOLUSDT` (`+13.30%`) and `ETHUSDT` (`+6.86%`) generate over 100% of net portfolio gains.

### 2.2 By Timeframe

| Timeframe | Trades | Win Rate | Sized Net Exp | Sized PF | Sized Comp Ret | Sized Max DD | Unsized PF | Cum R | OOS Trades / PF / Ret |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---|
| `15m` | 77 | 45.45% | +0.002880 | 1.4558 | +23.19% | 10.77% | 1.4137 | +22.18R | 12 / 2.4316 / +6.76% |
| `1h` | 83 | 31.33% | -0.002599 | 0.6567 | -20.43% | 28.78% | 0.7185 | -21.57R | 10 / 3.7025 / +7.54% |
| `4h` | 33 | 51.52% | +0.004289 | 1.8446 | +14.46% | 5.82% | 2.4876 | +14.16R | 11 / 0.6949 / -2.68% |

**Finding:** `1h` is the primary source of timeframe losses (`-20.43%`, `28.78%` DD, `-21.57R`), yet `1h` paradoxically shows `OOS PF = 3.7025` (`10` trades). Conversely, `4h` shows the strongest full-sample `PF = 1.8446` (`33` trades), **but** fails OOS (`PF = 0.6949`, `-2.68%`, `11` trades).

### 2.3 By Direction

| Direction | Trades | Win Rate | Sized Net Exp | Sized PF | Sized Comp Ret | Sized Max DD | Unsized PF | Cum R | OOS Trades / PF / Ret |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---|
| `long` | 93 | 32.26% | -0.002696 | 0.6455 | -23.57% | 33.47% | 1.0116 | -25.08R | 15 / 0.1830 / -8.82% |
| `short` | 100 | 48.00% | +0.003984 | 1.6930 | +41.28% | 19.22% | 1.6578 | +39.84R | 18 / 5.3856 / +21.35% |

**Finding:** `long` setups are systematically destructive (`-23.57%`, `33.47%` DD, `22` consecutive losses, `OOS PF = 0.1830`), whereas `short` setups carry all gains (`+41.28%`, `OOS PF = 5.3856`).

### 2.4 By Market Regime

| Regime | Trades | Win Rate | Sized Net Exp | Sized PF | Sized Comp Ret | Sized Max DD | Unsized PF | Cum R | OOS Trades / PF / Ret |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---|
| `ranging` | 148 | 38.51% | +0.000543 | 1.0776 | +4.54% | 26.00% | 1.1992 | +8.04R | 24 / 1.9912 / +11.70% |
| `high_volatility` | 23 | 34.78% | -0.000750 | 0.8816 | -1.94% | 5.46% | 1.1161 | -1.72R | 5 / 1.0554 / +0.09% |
| `low_volatility` | 12 | 50.00% | +0.001500 | 1.2435 | +1.62% | 5.62% | 0.7571 | +1.80R | 0 / — / 0.00% |
| `trending_bull` | 6 | 83.33% | +0.011702 | 7.8524 | +7.09% | 1.02% | 4.8037 | +7.02R | 1 / 0.0000 / -1.02% |
| `trending_bear` | 4 | 50.00% | -0.000918 | 0.7749 | -0.37% | 1.04% | 1.2722 | -0.37R | 3 / 2.1298 / +0.67% |

**Finding:** `76.7%` of `H5` trades (`148/193`) occur in `ranging` markets (`PF = 1.0776`, `26.00%` DD). Trending and low/high volatility buckets have `4–23` trades each—too small for statistical inference.

### 2.5 By Trading Session (Entry Bar UTC)

| Session | Trades | Win Rate | Sized Net Exp | Sized PF | Sized Comp Ret | Sized Max DD | Unsized PF | Cum R | OOS Trades / PF / Ret |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---|
| `00-08_UTC_Asia` | 106 | 43.40% | +0.002065 | 1.3331 | +21.43% | 9.79% | 1.6723 | +21.89R | 19 / 1.4006 / +3.61% |
| `08-17_UTC_London_NY_Open` | 13 | 30.77% | -0.001765 | 0.7684 | -2.30% | 5.02% | 0.8381 | -2.29R | 5 / 0.5782 / -1.86% |
| `17-24_UTC_NY_Late` | 74 | 37.84% | -0.000652 | 0.9083 | -5.78% | 20.65% | 0.9120 | -4.83R | 9 / 6.5570 / +9.74% |

*(Note: `H5` filters `signal_time` outside `08–17 UTC`; the `13` trades in `08-17_UTC_London_NY_Open` are `4h` or boundary signals whose next-bar `entry_time` opens at `08:00 UTC`.)*

**Finding:** `00–08 UTC` (Asia) drives all full-sample profit (`+21.43%`, `9.79%` DD), while `17–24 UTC` (NY Late) loses `-5.78%` overall with `20.65%` DD, yet spikes to `OOS PF = 6.5570` (`9` trades).

### 2.6 By Volatility Bucket (Signal-Bar ATR%)

| Volatility Bucket | Trades | Win Rate | Sized Net Exp | Sized PF | Sized Comp Ret | Sized Max DD | Unsized PF | Cum R | OOS Trades / PF / Ret |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---|
| `low_atr_lt_0.4pct` | 53 | 47.17% | +0.002683 | 1.4040 | +13.97% | 10.78% | 1.3575 | +14.22R | 2 / 999.0 / +4.51% |
| `mid_atr_0.4_to_0.8pct` | 77 | 36.36% | -0.000803 | 0.8880 | -6.82% | 16.69% | 0.8739 | -6.18R | 12 / 2.3879 / +7.90% |
| `high_atr_ge_0.8pct` | 63 | 39.68% | +0.001068 | 1.1778 | +5.93% | 12.77% | 1.6113 | +6.73R | 19 / 0.9360 / -0.88% |

### 2.7 By Entry Confirmation

| Confirmation Dimension | Subgroup | Trades | Win Rate | Sized Net Exp | Sized PF | Sized Comp Ret | Sized Max DD | Cum R | OOS Trades / PF / Ret |
|---|---|---:|---:|---:|---:|---:|---:|---:|---|
| `htf_ema_alignment` | `htf_ema_aligned` | 91 | 51.65% | +0.003888 | 1.7033 | +38.56% | 9.23% | +35.38R | 15 / 5.3348 / +17.07% |
| `htf_ema_alignment` | `htf_ema_counter` | 102 | 30.39% | -0.002021 | 0.7356 | -19.82% | 28.29% | -20.61R | 18 / 0.5915 / -4.94% |
| `signal_candle_body` | `strong_body_ge_0.5` | 122 | 43.44% | +0.002096 | 1.3290 | +25.10% | 15.54% | +25.58R | 22 / 2.5383 / +13.36% |
| `signal_candle_body` | `weak_body_lt_0.5` | 71 | 35.21% | -0.001522 | 0.7859 | -11.16% | 15.71% | -10.81R | 11 / 0.7309 / -2.03% |
| `relative_volume` | `high_relvol_ge_1.2` | 86 | 39.53% | +0.001546 | 1.2361 | +11.89% | 19.62% | +13.30R | 17 / 2.7611 / +10.65% |
| `relative_volume` | `normal_relvol_lt_1.2` | 107 | 41.12% | +0.000137 | 1.0204 | -0.70% | 18.72% | +1.47R | 16 / 1.0752 / +0.47% |

### 2.8 By Holding Duration

| Holding Duration | Trades | Win Rate | Sized Net Exp | Sized PF | Sized Comp Ret | Sized Max DD | Unsized PF | Cum R | OOS Trades / PF / Ret |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---|
| `lt_4h` | 20 | 35.00% | -0.001244 | 0.8457 | -2.81% | 8.12% | 0.7614 | -2.49R | 4 / 4.0996 / +3.45% |
| `4h_to_24h` | 80 | 36.25% | +0.000245 | 1.0333 | +0.40% | 19.53% | 0.7396 | +1.96R | 9 / 2.4557 / +6.49% |
| `24h_to_72h` | 40 | 30.00% | -0.003321 | 0.5752 | -12.98% | 20.31% | 0.5733 | -13.28R | 3 / 2.2825 / +1.33% |
| `ge_72h` | 53 | 56.60% | +0.005391 | 2.3001 | +31.02% | 7.61% | 2.6934 | +28.57R | 17 / 1.0361 / +0.12% |

### 2.9 By Stop Distance

| Stop Distance | Trades | Win Rate | Sized Net Exp | Sized PF | Sized Comp Ret | Sized Max DD | Unsized PF | Cum R | OOS Trades / PF / Ret |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---|
| `tight_lt_0.8pct` | 38 | 57.89% | +0.005572 | 2.0086 | +22.64% | 7.62% | 2.0250 | +21.17R | 2 / 999.0 / +4.51% |
| `medium_0.8_to_1.5pct` | 50 | 34.00% | -0.001144 | 0.8520 | -6.32% | 12.05% | 0.9134 | -5.72R | 4 / 5.0011 / +4.78% |
| `wide_1.5_to_3.0pct` | 60 | 28.33% | -0.003517 | 0.5508 | -19.65% | 24.03% | 0.5500 | -21.10R | 11 / 1.1326 / +0.74% |
| `very_wide_ge_3.0pct` | 45 | 48.89% | +0.004536 | 1.9437 | +21.49% | 4.66% | 2.2853 | +20.41R | 16 / 1.1800 / +1.30% |

### 2.10 Consecutive Loss Streaks (`>= 3` Losses)

`H5` experienced **15** losing streaks of length `>= 3`, peaking at **12 consecutive losses** twice in October 2026:
- `2026-10-15T05:00:00Z` to `2026-10-21T08:59:59Z`: `12` losses, `-13.90%` sum net PnL.
- `2026-10-15T18:00:00Z` to `2026-10-28T08:59:59Z`: `12` losses, `-13.75%` sum net PnL.
- `2026-09-22T05:00:00Z` to `2026-10-05T03:59:59Z`: `9` losses, `-9.67%` sum net PnL.
- `2026-11-05` to `2026-11-10`: two `6`-loss streaks (`-7.34%` and `-7.14%`).

---

## 3. Summary: Where Gains Generate vs Where Losses Originate

- **Where H5 Generates Gains:** `short` setups (`+41.28%`), `htf_ema_aligned` (`+38.56%`), `strong_body_ge_0.5` (`+25.10%`), `00–08 UTC` Asia (`+21.43%`), `SOLUSDT`/`ETHUSDT` (`+13.30%`/`+6.86%`), and `15m`/`4h` (`+23.19%`/`+14.46%`).
- **Where H5 Losses Originate:** `long` setups (`-23.57%`, `33.47%` DD), `1h` setups (`-20.43%`, `28.78%` DD), `htf_ema_counter` (`-19.82%`, `28.29%` DD), `wide_1.5_to_3.0pct` stops (`-19.65%`, `24.03%` DD), `24h_to_72h` holds (`-12.98%`), `BTCUSDT` (`-5.84%`), and `17–24 UTC` NY Late (`-5.78%`).
