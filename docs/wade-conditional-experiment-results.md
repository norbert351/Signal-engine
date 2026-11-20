# WADE-SWEEP-BMS Conditional Experiment Results & Robustness Verification

**Date:** 2026-11-20  
**Branch:** `research/wade-conditional-edge-validation`  
**Research Job ID:** `wade-cond-val-v1`  
**Engine:** `2.0.0-portfolio-integrity` | **Cost Model:** `costs-v1` (`base`)  
**Dataset:** `staging_candles_42465.json` (`42,465` candles, SHA-256 `f42b6b7339200ca1ca3dd6d165dc2c8354637ab4fd589da108f8cf706519a46c`)

---

## 1. Overall & Partitioned Performance Comparison (Stage 4 & Stage 6)

| Experiment ID | Trades (`N_eff`) | W / L (WR) | Sized PF | Sized Exp | Comp Ret | Max DD | Cum R | OOS Trades / PF / Ret | WF Folds | Classification vs `H5` |
|---|---:|---|---:|---:|---:|---:|---:|---|---:|---|
| `EXP-WADE-V2-BASE` | 227 (`46.20`) | 83 / 144 (36.56%) | 1.0132 | +0.000094 | -1.31% | 29.82% | +2.14R | 52 / 1.1846 / +4.92% | 2/4 | **BASELINE** |
| `EXP-WADE-V2-H5` | 193 (`45.88`) | 78 / 115 (40.41%) | 1.1152 | +0.000765 | +10.91% | 25.64% | +14.77R | 43 / 1.4450 / +9.80% | 3/4 | **CONTROL** |
| `EXP-WADE-COND-A` (`4h`) | 36 (`12.57`) | 16 / 20 (44.44%) | 1.5319 | +0.002966 | +10.82% | 6.65% | +10.68R | 14 / 0.5462 / -4.85% | 2/4 | `INSUFFICIENT_SAMPLE` |
| `EXP-WADE-COND-B` (`Short`) | 195 (`53.71`) | 84 / 111 (43.08%) | 1.3237 | +0.002070 | +35.30% | 26.17% | +40.37R | 42 / 2.9145 / +36.19% | 2/4 | `NO_SIGNIFICANT_IMPROVEMENT` |
| `EXP-WADE-COND-C` (`Asia`) | 168 (`48.98`) | 63 / 105 (37.50%) | 0.9999 | -0.000001 | -3.61% | 24.35% | -0.01R | 35 / 1.2517 / +4.33% | 3/4 | `DEGRADED` |
| `EXP-WADE-COND-D` (`4h+Short`) | 36 (`18.35`) | 11 / 25 (30.56%) | 0.8336 | -0.001119 | -4.38% | 15.13% | -4.03R | 10 / 1.5646 / +2.78% | 1/4 | `INSUFFICIENT_SAMPLE` |
| `EXP-WADE-COND-E` (`4h+Short+Asia`) | 23 (`15.23`) | 7 / 16 (30.43%) | 0.8974 | -0.000702 | -1.93% | 11.37% | -1.61R | 6 / 1.8939 / +2.67% | 1/4 | `INSUFFICIENT_SAMPLE` |

*(Zero experiments passed all mandatory promotion gates: `all_gates_pass = False` for every variant.)*

---

## 2. Uncertainty Intervals & Effective Sample Size

| Experiment ID | Unique Entry Days | Max Symbol Share | Overall WR 95% Wilson CI | OOS WR 95% Wilson CI | Overall Net PnL 95% Boot CI | OOS Net PnL 95% Boot CI |
|---|---:|---:|---|---|---|---|
| `EXP-WADE-V2-BASE` | 79 | 27.75% | [0.3057, 0.4300] | [0.2987, 0.5581] | [-0.001919, +0.002028] | [-0.002611, +0.004986] |
| `EXP-WADE-V2-H5` | 78 | 26.42% | [0.3374, 0.4746] | [0.3251, 0.6108] | [-0.001500, +0.002822] | [-0.001863, +0.006691] |
| `EXP-WADE-COND-A` | 30 | 36.11% | [0.2954, 0.6042] | [0.0757, 0.4759] | [-0.002141, +0.008503] | [-0.009308, +0.003600] |
| `EXP-WADE-COND-B` | 77 | 26.15% | [0.3633, 0.5009] | [0.4449, 0.7296] | [-0.000200, +0.004276] | [+0.003321, +0.013178] |
| `EXP-WADE-COND-C` | 74 | 29.17% | [0.3054, 0.4502] | [0.2555, 0.5643] | [-0.002382, +0.002365] | [-0.003438, +0.006542] |
| `EXP-WADE-COND-D` | 29 | 33.33% | [0.1800, 0.4686] | [0.1682, 0.6873] | [-0.005284, +0.003654] | [-0.006203, +0.013027] |
| `EXP-WADE-COND-E` | 17 | 34.78% | [0.1560, 0.5087] | [0.1876, 0.8124] | [-0.006619, +0.005429] | [-0.007319, +0.016635] |

**Key Statistical Finding:** Every single experiment—including `COND-B` (`[-0.000200, +0.004276]`)—has an overall 95% bootstrap net PnL confidence interval that includes zero.

---

## 3. Purged Walk-Forward, Cost Sensitivity, Parameter Neighbors & Cross-Symbol Breakdown

| Experiment ID | WF Fold PFs (1 / 2 / 3 / 4) | Cost Sens PF (`Opt` / `Base` / `Cons` / `Stress`) | Train Grid Pos | Cross-Symbol (`BNBUSDT` / `BTCUSDT` / `ETHUSDT` / `SOLUSDT`) | Failed Gates |
|---|---|---|---|---|---|
| `BASE` | 0.816 / 1.004 / 0.655 / 1.362 | 1.147 / 1.013 / 0.909 / 0.711 | 3/5 | `2/4`: 0.804 / 0.766 / 1.484 / 1.253 | `overall_sized_max_drawdown` |
| `H5` | 1.037 / 1.045 / 0.580 / 1.712 | 1.269 / 1.115 / 0.990 / 0.755 | 5/5 | `2/4`: 0.987 / 0.853 / 1.245 / 1.451 | `overall_sized_max_drawdown` |
| `COND-A` | 1.113 / 1.561 / 0.277 / 0.546 | 1.619 / 1.532 / 1.447 / 1.253 | 5/5 | `2/4`: 0.842 / 0.943 / 1.117 / 12.698 | `total_sample_size`, `oos_sample_size`, `oos_sized_net_expectancy`, `oos_sized_profit_factor` |
| `COND-B` | 0.536 / 0.983 / 1.675 / 2.915 | 1.491 / 1.324 / 1.222 / 1.003 | **0/5** | `4/4`: 1.221 / 1.266 / 1.233 / 1.588 | `overall_sized_max_drawdown` |
| `COND-C` | 1.195 / 1.054 / 0.377 / 1.535 | 1.158 / 1.000 / 0.878 / 0.655 | 4/5 | `3/4`: 1.258 / 0.702 / 1.000 / 1.249 | `overall_sized_max_drawdown`, `overall_sized_profit_factor` |
| `COND-D` | 0.322 / 0.000 / 0.434 / 1.565 | 0.833 / 0.834 / 0.883 / 0.972 | 0/5 | `1/4`: 0.988 / 0.621 / 0.247 / 2.939 | `total_sample_size`, `oos_sample_size`, `overall_sized_profit_factor`, `walk_forward_consistency`, `cross_symbol_majority` |
| `COND-E` | 0.414 / 0.000 / 0.546 / 1.894 | 0.886 / 0.897 / 0.965 / 1.098 | 0/5 | `1/4`: 0.283 / 0.635 / 0.364 / 4.226 | `total_sample_size`, `oos_sample_size`, `overall_sized_profit_factor`, `walk_forward_consistency`, `cross_symbol_majority` |
