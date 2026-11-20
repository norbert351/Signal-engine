# WADE-SWEEP-BMS Out-of-Sample and Walk-Forward Analysis

**Split Methodology:** Chronological `60% / 20% / 20%` (`train / validation / oos`) per `(symbol, timeframe)` stream; `4`-fold anchored expanding `purged_walk_forward_portfolio` with `purge_bars=5`, `embargo_bars=5`, and fold-isolated portfolio post-processing.

---

## 1. Out-of-Sample (OOS) Validation Summary (Position-Sized, `base` Costs)

| Experiment | OOS Trades (W/L) | OOS Win Rate | OOS Sized PF | OOS Sized Exp | OOS Sized Comp Ret | OOS Sized Max DD | OOS Unsized PF | OOS Unsized DD | OOS Cum R |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `BASE` | 52 (22/30) | 42.31% | 1.1846 | +0.001062 | +4.92% | 7.69% | 1.1424 | 22.42% | +5.52R |
| `H1` | 52 (22/30) | 42.31% | 1.4213 | +0.001855 | +9.43% | 5.06% | 1.1424 | 22.42% | +5.52R |
| `H2` | 52 (22/30) | 42.31% | 1.1846 | +0.001062 | +4.92% | 7.69% | 1.1424 | 22.42% | +5.52R |
| `H3` | 43 (24/19) | 55.81% | 2.4075 | +0.006639 | +29.40% | 6.62% | 2.4360 | 19.78% | +28.55R |
| `H4` | 24 (8/16) | 33.33% | 0.7463 | -0.001755 | -4.15% | 7.27% | 1.1311 | 13.69% | -4.21R |
| `H5` | 43 (20/23) | 46.51% | 1.4450 | +0.002343 | +9.80% | 6.42% | 1.3118 | 15.84% | +10.07R |
| `H6` | 50 (21/29) | 42.00% | 1.1575 | +0.000905 | +3.95% | 8.61% | 1.1512 | 21.46% | +4.52R |

---

## 2. Purged Walk-Forward Portfolio Results (4 Folds, Position-Sized)

| Experiment | Passed / Total | Pass % | Fold 1 (Trades / PF / Exp / DD) | Fold 2 (Trades / PF / Exp / DD) | Fold 3 (Trades / PF / Exp / DD) | Fold 4 (Trades / PF / Exp / DD) |
|---|---:|---:|---|---|---|---|
| `BASE` | 2 / 4 | 50.0% | 54 / 0.8164 / -0.001199 / 14.88% | 76 / 1.0040 / +0.000026 / 17.62% | 59 / 0.6549 / -0.002654 / 22.49% | 51 / 1.3618 / +0.001966 / 7.69% |
| `H1` | 1 / 4 | 25.0% | 54 / 0.8270 / -0.000943 / 13.05% | 76 / 0.9845 / -0.000108 / 19.29% | 59 / 0.7480 / -0.001723 / 19.30% | 51 / 1.6912 / +0.002815 / 5.06% |
| `H2` | 1 / 4 | 25.0% | 54 / 0.7193 / -0.001442 / 12.89% | 76 / 0.7981 / -0.001052 / 15.82% | 59 / 0.5083 / -0.002559 / 16.28% | 51 / 1.3618 / +0.001966 / 7.69% |
| `H3` | 2 / 4 | 50.0% | 42 / 0.4378 / -0.004243 / 19.19% | 54 / 0.9668 / -0.000221 / 10.90% | 38 / 1.5185 / +0.003035 / 6.90% | 43 / 2.4075 / +0.006639 / 6.62% |
| `H4` | 0 / 4 | 0.0% | 44 / 0.7404 / -0.001750 / 13.70% | 57 / 0.8945 / -0.000709 / 16.09% | 43 / 0.6386 / -0.002817 / 16.96% | 23 / 0.8010 / -0.001338 / 6.45% |
| `H5` | 3 / 4 | 75.0% | 41 / 1.0373 / +0.000207 / 13.00% | 60 / 1.0447 / +0.000278 / 13.18% | 54 / 0.5803 / -0.003320 / 23.88% | 42 / 1.7124 / +0.003468 / 6.42% |
| `H6` | 2 / 4 | 50.0% | 47 / 0.7688 / -0.001537 / 14.88% | 48 / 1.0269 / +0.000165 / 9.78% | 46 / 0.5998 / -0.002960 / 21.09% | 49 / 1.3405 / +0.001843 / 8.61% |

---

## 3. Chronological Stability & Train-Grid Sensitivity

| Experiment | Train Grid Positive / Total | Isolated Peak? | Chronological Consistency Assessment |
|---|---:|---|---|
| `BASE` | 3 / 5 | No | Marginal (`Fold 2` barely +0.000026; `Fold 1` & `Fold 3` negative; `Fold 4` positive) |
| `H1` | 1 / 5 | Yes | Unstable (`3/4` folds negative; isolated train parameter peak) |
| `H2` | 2 / 5 | No | Degraded (`3/4` folds negative; OOS identical to BASE because OOS DD `7.69% < 10%` throttle) |
| `H3` | **0 / 5** | No (all negative) | **Severely unstable across time:** loses money on all 5 train configs (`PF 0.754–0.939`) and Folds 1–2 (`0.438`, `0.967`); gains concentrated in Folds 3–4 |
| `H4` | 4 / 5 | No | Fails OOS (`24 < 30` trades, `PF=0.7463`) and `0/4` walk-forward folds |
| `H5` | 5 / 5 | No | Best WF pass rate (`3/4 = 75%`), but Folds 1–2 are barely above 1.0 (`1.037`, `1.045`) and Fold 3 suffers `23.88%` DD (`PF=0.5803`) |
| `H6` | 1 / 5 | Yes | Isolated train parameter peak; `2/4` WF folds |
