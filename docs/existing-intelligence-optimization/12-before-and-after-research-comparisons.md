# 12 — Before-and-After Research Comparisons (`HTF-A2-TREND-PULLBACK-SHORT`)

- **Script:** `scripts/run_stage_b_optimization_validation.mjs`
- **Artifact:** `artifacts/existing-intelligence-optimization/stage_b_optimization_results.json`
- **Cost Model:** `cost-v2-20bps`, **Base Risk:** `1.0%` (`R0` vs `R6`), **Dataset SHA-256:** `b1aaea032388c82baafb9759247f5e42e878f4be77cbdcbd0b6f1127931459c6`.

| Variant | Accepted | OOS (n) | Overall PF | OOS PF | Net Expectancy (R) | Comp. Return | Max DD (%) | WF Folds | Cluster 95% CI | Failed Gates |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | :---: | :---: | :--- |
| **`BASE__R0` (Frozen Baseline)** | 433 | 89 | 1.1085 | 1.8777 | +0.0641 | +8.8% | 35.50% | 3/6 | [-0.1102, 0.1830] | `maxDrawdownPct` |
| `BASE__R6` (Risk-Only `R6`) | 412 | 84 | 1.1917 | 2.2430 | +0.1104 | +16.6% | 20.89% | 3/6 | [-0.0781, 0.2282] | `maxDrawdownPct` |
| **`B_STRUCT__R6`** | 396 | 77 | 1.2295 | 1.8276 | +0.1318 | +17.0% | **19.94%** | **4/6** | [-0.0828, 0.2271] | **None** |
| **`F_MTF__R6`** | 360 | 76 | 1.2458 | 1.8893 | +0.1355 | +14.9% | **20.00%** | 3/6 | [-0.0489, 0.2607] | **None** |
| `BFG_STRUCT_MTF_XMK__R0` | 342 | 72 | 1.3283 | 2.2316 | +0.1773 | +48.5% | 24.93% | 3/6 | [-0.0607, 0.2628] | `maxDrawdownPct` |
| **`BFG_SL_MIN15__R6`** | **333** | **70** | **1.3850** | **2.3916** | **+0.2038** | **+25.4%** | **17.27%** | **3/6** | [-0.0332, 0.2898] | **None** |
| `BFGD_STRUCT_MTF_XMK_LIQ__R6` | 302 | 62 | 1.4838 | 2.3975 | +0.2522 | +34.0% | 22.27% | 3/6 | **[+0.0140, +0.3683]** | `maxDrawdownPct` |

## Cost Sensitivity on `BFG_STRUCT_MTF_XMK__R6`
- `0 bps`: PF `1.4055`, OOS PF `2.2455`, NetR `+0.2101R`, DD `17.81%`
- `10 bps`: PF `1.3325`, OOS PF `2.1278`, NetR `+0.1784R`, DD `20.28%`
- `20 bps`: PF `1.3062`, OOS PF `2.0904`, NetR `+0.1668R`, DD `21.00%`
- `30 bps`: PF `1.2601`, OOS PF `2.0177`, NetR `+0.1452R`, DD `22.75%`
- `50 bps`: PF `1.1556`, OOS PF `1.8474`, NetR `+0.0917R`, DD `29.27%`
- `cost-v2-tiered`: PF `1.2834`, OOS PF `2.0592`, NetR `+0.1561R`, DD `21.86%`
