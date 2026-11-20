# WADE-SWEEP-BMS Symbol, Timeframe, Direction, Regime & Session Analysis

**Dataset:** `staging_candles_42465.json` (`2026-01-22T00:00:00Z` to `2026-11-19T08:44:00Z`, `42,465` candles)  
**Metrics Reported:** Position-sized (`sized_PF`, `sized_net_exp`, `sized_comp_ret`, `CumR`) alongside `unsized_PF` (`base` costs).

---

## 1. Per-Symbol Performance (Overall & OOS)

| Experiment | `BNBUSDT` (Trades / Sized PF / Sized Exp) | `BTCUSDT` (Trades / Sized PF / Sized Exp) | `ETHUSDT` (Trades / Sized PF / Sized Exp) | `SOLUSDT` (Trades / Sized PF / Sized Exp) | Positive Symbols |
|---|---|---|---|---|---|
| `BASE` | 63 / 0.8040 / -0.001483 | 62 / 0.7659 / -0.001843 | 46 / 1.4835 / +0.002854 | 56 / 1.2533 / +0.001746 | 2 / 4 |
| `H1` | 63 / 0.9418 / -0.000400 | 62 / 0.7570 / -0.002027 | 46 / 1.5611 / +0.002931 | 56 / 1.0553 / +0.000349 | 2 / 4 |
| `H2` | 63 / 0.7196 / -0.001200 | 62 / 0.7924 / -0.000727 | 46 / 1.3916 / +0.001042 | 56 / 1.1498 / +0.000547 | 2 / 4 |
| `H3` | 50 / 0.8013 / -0.001579 | 48 / 0.9766 / -0.000164 | 50 / 1.2238 / +0.001465 | 44 / 1.8726 / +0.004633 | 2 / 4 |
| `H4` | 29 / 0.7514 / -0.001931 | 41 / 0.6938 / -0.002438 | 24 / 1.6153 / +0.003506 | 27 / 0.8257 / -0.001387 | 1 / 4 |
| `H5` | 47 / 0.9868 / -0.000090 | 51 / 0.8527 / -0.001067 | 47 / 1.2448 / +0.001535 | 48 / 1.4506 / +0.002795 | 2 / 4 |
| `H6` | 46 / 0.7138 / -0.002188 | 38 / 0.7105 / -0.002075 | 38 / 1.5998 / +0.003302 | 48 / 1.1852 / +0.001272 | 2 / 4 |

- **Negative `BNBUSDT` and `BTCUSDT` persist across all 7 experiments.** Even in `H3` and `H5`, overall `BNBUSDT` (`0.8013` / `0.9868`) and `BTCUSDT` (`0.9766` / `0.8527`) remain net negative.
- **OOS per-symbol:** In `H3`, all 4 OOS symbols are positive (`BNBUSDT` 11t PF `2.2068`, `BTCUSDT` 10t PF `4.0414`, `ETHUSDT` 11t PF `1.8593`, `SOLUSDT` 11t PF `2.2283`), but each has only `10–11` trades. In `H5` OOS, `BTCUSDT` remains negative (`14` trades, `sized_PF = 0.8200`, `CumR = -1.82R`).

---

## 2. Per-Timeframe Performance (Position-Sized)

| Experiment | `15m` (Trades / Sized PF / Comp Ret / CumR) | `1h` (Trades / Sized PF / Comp Ret / CumR) | `4h` (Trades / Sized PF / Comp Ret / CumR) |
|---|---|---|---|
| `BASE` | 96 / 1.0730 / +4.14% / +5.20R | 95 / 0.8065 / -14.24% / -13.73R | 36 / 1.5319 / +10.82% / +10.68R |
| `H1` | 96 / 1.0745 / +4.62% / +5.20R | 95 / 0.8294 / -11.36% / -13.73R | 36 / 1.4762 / +4.84% / +10.68R |
| `H2` | 96 / 0.9638 / -0.86% / +5.20R | 95 / 0.6740 / -14.49% / -13.73R | 36 / 1.8815 / +11.98% / +10.68R |
| `H3` | 82 / 1.0814 / +3.23% / +5.04R | 74 / 1.2761 / +10.98% / +12.47R | 36 / 1.0676 / +0.98% / +1.52R |
| `H4` | 51 / 0.6881 / -12.92% / -13.29R | 49 / 0.8127 / -6.81% / -6.81R | 21 / 1.8059 / +9.25% / +9.17R |
| `H5` | 77 / 1.4558 / +23.19% / +22.18R | 83 / 0.6567 / -20.43% / -21.57R | 33 / 1.8446 / +14.46% / +14.16R |
| `H6` | 45 / 1.2065 / +5.37% / +6.10R | 89 / 0.7589 / -15.67% / -16.08R | 36 / 1.5319 / +10.82% / +10.68R |

The `1h` timeframe is a severe drag in 6 of 7 experiments (`PF 0.6567–0.8294`, `-6.81R` to `-21.57R`); only `H3` turns `1h` positive (`PF 1.2761`), while `H3` simultaneously weakens `4h` (`PF 1.0676` vs `1.5319` in BASE).

---

## 3. Long vs Short Directional Asymmetry

| Experiment | `long` (Trades / WR / Sized PF / Comp Ret / CumR) | `short` (Trades / WR / Sized PF / Comp Ret / CumR) |
|---|---|---|
| `BASE` | 122 / 27.05% / 0.5510 / -38.21% / -45.49R | 105 / 47.62% / 1.7817 / +51.95% / +47.63R |
| `H1` | 122 / 27.05% / 0.4870 / -40.77% / -45.49R | 105 / 47.62% / 1.8788 / +56.85% / +47.63R |
| `H2` | 122 / 27.05% / 0.7986 / -9.27% / -45.49R | 105 / 47.62% / 1.1311 / +3.99% / +47.63R |
| `H3` | 63 / 33.33% / 0.5869 / -19.11% / -20.15R | 129 / 44.96% / 1.4852 / +38.69% / +39.18R |
| `H4` | 66 / 27.27% / 0.5851 / -21.24% / -22.85R | 55 / 41.82% / 1.3383 / +11.59% / +11.92R |
| `H5` | 93 / 32.26% / 0.6455 / -23.57% / -25.08R | 100 / 48.00% / 1.6930 / +41.28% / +39.84R |
| `H6` | 94 / 26.60% / 0.5092 / -31.91% / -36.84R | 76 / 47.37% / 1.9105 / +40.09% / +37.55R |

Every single variant exhibits extreme directional asymmetry: `long` trades lose `-19.11%` to `-40.77%` (`sized_PF 0.4870–0.7986`), while `short` trades generate all profits (`sized_PF 1.1311–1.9105`). `H3` improves on `BASE` primarily because HTF filtering cuts `long` trades from `122` to `63` and shifts the mix toward `short` (`129` trades).

---

## 4. Regime & UTC Session Breakdown

- **Regimes (`BASE` / `H3` / `H5`):**
  - `ranging` accounts for ~75% of trades (`171/227` BASE, `136/192` H3, `148/193` H5): `BASE` `sized_PF = 1.0331`, `H3` `1.2075`, `H5` `1.0776`.
  - `high_volatility`: `BASE` `31t` `PF=0.8618`, `H3` `18t` `PF=1.4120`, `H5` `23t` `PF=0.8816`.
  - `low_volatility`: `H3` collapses to `PF=0.5722` (`30t`, `-10.45R`).
  - `trending_bull` (`4–8t`) and `trending_bear` (`1–4t`) have too few trades for statistical inference.
- **UTC Sessions (bucketed by `entry_time`):**
  - `BASE`: `00–08 UTC (Asia)` `78t` `sized_PF=1.2342` (`+11.03%`, `+11.80R`); `08–17 UTC (London/NY Open)` `111t` `sized_PF=0.8865` (`-10.54%`, `-9.71R`); `17–24 UTC (NY Late)` `38t` `sized_PF=1.0020` (`-0.50%`, `+0.05R`).
  - `H5` (excludes `08–17 UTC` signal bars; `13` trades still enter at `08:00+ UTC` from `4h` `04:00` signals): `00–08 UTC` `106t` `sized_PF=1.3331` (`+21.43%`, `+21.89R`), `08–17 UTC` `13t` `sized_PF=0.7684` (`-2.30%`, `-2.29R`), `17–24 UTC` `74t` `sized_PF=0.9083` (`-5.78%`, `-4.83R`). **100% of H5's net profit is concentrated in `00–08 UTC`.**
