# WADE-SWEEP-BMS Drawdown Mechanism Analysis

**Date:** 2026-11-20  
**Branch:** `research/wade-conditional-edge-validation`  
**Research Job ID:** `wade-cond-val-v1`  
**Engine:** `2.0.0-portfolio-integrity` | **Cost Model:** `costs-v1` (`base`)

---

## 1. Why All Seven Prior Experiments Exceeded the 20% Drawdown Gate

Investigation of `EXP-WADE-V2-BASE` (`29.82%` DD), `EXP-WADE-V2-H5` (`25.64%` DD), and `EXP-WADE-COND-A`–`E` identifies four interacting drawdown mechanisms:

1. **High Concurrent & Correlated Exposure:** `BASE` reached `12` concurrent positions (`8` simultaneously losing) across 4 correlated crypto majors (`BNBUSDT`, `BTCUSDT`, `ETHUSDT`, `SOLUSDT`). `H5` reached `11` concurrent positions (`9` simultaneously losing).
2. **Stop-Loss Clustering:** In `BASE`, `151` stop-loss exits occurred and `115` (`76.2%`) occurred within `24h` of a prior stop-loss exit. In `H5`, `126` stop-loss exits occurred with `93` (`73.8%`) within `24h` of a prior stop-loss.
3. **Extended Consecutive Loss Streaks (Not Single Outlier Losses):** Top-5 worst losses account for only `4.56%` (`BASE`) and `5.49%` (`H5`) of total losses; top-10 account for `8.78%` (`BASE`) and `10.59%` (`H5`). Instead, drawdowns are driven by long streaks of `1%`-risk stop-outs: `18` consecutive losses in `BASE` and `12` consecutive losses (twice, in October 2026) in `H5`.
4. **Multi-Month Equity Recovery Periods:** `BASE` spent `2,192.75` hours in drawdown (`864.0` hours to recover); `H5` spent `2,085.0` hours in drawdown (`2,086.25` hours to recover); `COND-B` (`Short`) spent `3,794.0` hours in drawdown.

### Drawdown Diagnostics Across Entry Experiments

| Experiment ID | Trades | Losing | Max DD | DD Duration (h) | Recovery (h) | Max Consec Losses | Max Conc Pos / Losing | SL Exits / <=24h Clustered | Top-5 / Top-10 Loss Share |
|---|---:|---:|---:|---:|---:|---:|---|---:|---|
| `EXP-WADE-V2-BASE` | 227 | 144 | 29.82% | 2,192.75 | 864.00 | 18 | 12 / 8 | 151 / 115 | 4.56% / 8.78% |
| `EXP-WADE-V2-H5` | 193 | 115 | 25.64% | 2,085.00 | 2,086.25 | 12 | 11 / 9 | 126 / 93 | 5.49% / 10.59% |
| `EXP-WADE-COND-A` | 36 | 20 | 6.65% | 844.00 | 864.00 | 5 | 4 / 4 | 22 / 4 | 28.06% / 54.60% |
| `EXP-WADE-COND-B` | 195 | 111 | 26.17% | 3,794.00 | 3,794.00 | 16 | 12 / 7 | 124 / 82 | 6.33% / 11.94% |
| `EXP-WADE-COND-C` | 168 | 105 | 24.35% | 2,192.75 | 1,156.00 | 11 | 12 / 9 | 113 / 82 | 6.90% / 12.97% |
| `EXP-WADE-COND-D` | 36 | 25 | 15.13% | 4,044.00 | 0.00 | 10 | 4 / 3 | 27 / 8 | 21.80% / 42.98% |
| `EXP-WADE-COND-E` | 23 | 16 | 11.37% | 4,044.00 | 0.00 | 7 | 4 / 3 | 17 / 4 | 33.09% / 64.95% |

---

## 2. Independent Risk-Management Modifications (Stage 5)

We tested four portfolio risk-management rules separately from entry filters (maintaining `risk_fraction = 0.01`, without optimizing sizing to mask DD):

| Experiment ID | Rule | Trades | OOS Trades | Sized PF | Comp Ret | Max DD | WF Folds | Classification vs `H5` |
|---|---|---:|---:|---:|---:|---:|---:|---|
| `EXP-WADE-RM1-BASE` | `BASE` + `max_concurrent=3` | 94 | 20 | 0.7350 | -18.30% | 28.22% | 1/4 | `INSUFFICIENT_SAMPLE` |
| `EXP-WADE-RM1-H5` | `H5` + `max_concurrent=3` | 76 | 17 | 1.0039 | -1.03% | 19.93% | 1/4 | `INSUFFICIENT_SAMPLE` |
| `EXP-WADE-RM2-BASE` | `BASE` + `max_same_dir=2` | 121 | 26 | 1.0468 | +3.14% | 14.53% | 0/4 | `INSUFFICIENT_SAMPLE` |
| `EXP-WADE-RM2-H5` | `H5` + `max_same_dir=2` | 93 | 26 | 1.0086 | -0.42% | 11.51% | 1/4 | `INSUFFICIENT_SAMPLE` |
| `EXP-WADE-RM3-H5` | `H5` + `max_per_sym=1` | 105 | 23 | 1.1423 | +8.19% | 18.43% | 3/4 | `INSUFFICIENT_SAMPLE` |
| `EXP-WADE-RM4-H5` | `H5` + `max_open_risk=3%` | 76 | 17 | 1.0039 | -1.03% | 19.93% | 1/4 | `INSUFFICIENT_SAMPLE` |

*(Note: Because `risk_fraction = 0.01` per trade, `max_open_risk = 3%` in `RM4-H5` is mathematically equivalent to `max_concurrent = 3` in `RM1-H5`.)*

### Key Takeaways

- **Drawdown Can Be Capped, But Edge & Sample Collapse:** `RM2-H5` (`max_same_dir=2`) cut `H5` drawdown from `25.64%` to `11.51%`, and `RM3-H5` (`max_per_sym=1`) cut DD to `18.43%` (`WF=3/4`, `3/4` symbols positive, `PF=1.1423`). However, all six RM variants drop OOS sample size to `17–26` trades (`< 30` gate), and `RM1`/`RM2`/`RM4` degrade walk-forward consistency to `0/4–1/4` and collapse `H5` expectancy near breakeven (`PF 1.0039–1.0086`).
- **Root Cause:** `WADE-SWEEP-BMS` relies on taking simultaneous correlated signals during favorable bursts; capping concurrency removes both losing clusters and the winning bursts that offset them.
