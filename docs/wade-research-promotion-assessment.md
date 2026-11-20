# WADE-SWEEP-BMS Research Promotion Gate Assessment

**Gate Specification:** [research-promotion-gate-specification.md](file:///home/deploy/Signal-engine/docs/research-promotion-gate-specification.md) / `DEFAULT_PROMOTION_THRESHOLDS` ([promotion-gate.ts](file:///home/deploy/Signal-engine/packages/core/src/promotion-gate.ts))  
**Thresholds (Unmodified):** `totalTrades >= 100`, `oosTrades >= 30`, `oosNetExpectancy > 0`, `oosProfitFactor >= 1.15`, `overallProfitFactor >= 1.00`, `maxDrawdown <= 0.20`, `isolatedParameterPeak == false`, `walkForwardPositiveRatio >= 0.50`, `crossSymbolMajority`, `dataQualityStatus != INVALID`, reproducibility metadata present.

---

## 1. Mandatory Promotion Gate Matrix (Position-Sized Metrics)

| Gate Check | Required | `BASE` | `H1` | `H2` | `H3` | `H4` | `H5` | `H6` |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| `dataset_integrity` | `!= INVALID` | PASS | PASS | PASS | PASS | PASS | PASS | PASS |
| `reproducibility_metadata` | Present | PASS | PASS | PASS | PASS | PASS | PASS | PASS |
| `total_sample_size` | `>= 100` | PASS (227) | PASS (227) | PASS (227) | PASS (192) | PASS (121) | PASS (193) | PASS (170) |
| `oos_sample_size` | `>= 30` | PASS (52) | PASS (52) | PASS (52) | PASS (43) | **FAIL (24)** | PASS (43) | PASS (50) |
| `oos_sized_net_expectancy` | `> 0` | PASS (+0.001062) | PASS (+0.001855) | PASS (+0.001062) | PASS (+0.006639) | **FAIL (-0.001755)** | PASS (+0.002343) | PASS (+0.000905) |
| `oos_sized_profit_factor` | `>= 1.15` | PASS (1.1846) | PASS (1.4213) | PASS (1.1846) | PASS (2.4075) | **FAIL (0.7463)** | PASS (1.4450) | PASS (1.1575) |
| `overall_sized_profit_factor` | `>= 1.00` | PASS (1.0132) | PASS (1.0023) | **FAIL (0.9483)** | PASS (1.1469) | **FAIL (0.8790)** | PASS (1.1152) | PASS (1.0060) |
| `overall_sized_max_drawdown` | `<= 0.20` | **FAIL (29.82%)** | **FAIL (29.50%)** | **FAIL (20.20%)** | **FAIL (29.60%)** | **FAIL (24.92%)** | **FAIL (25.64%)** | **FAIL (29.04%)** |
| `oos_sized_max_drawdown` | `<= 0.20` | PASS (7.69%) | PASS (5.06%) | PASS (7.69%) | PASS (6.62%) | PASS (7.27%) | PASS (6.42%) | PASS (8.61%) |
| `parameter_stability` | `not isolated` | PASS (3/5) | **FAIL (1/5)** | PASS (2/5) | PASS* (0/5) | PASS (4/5) | PASS (5/5) | **FAIL (1/5)** |
| `walk_forward_consistency` | `>= 0.50` | PASS (2/4) | **FAIL (1/4)** | **FAIL (1/4)** | PASS (2/4) | **FAIL (0/4)** | PASS (3/4) | PASS (2/4) |
| `cross_symbol_majority` | `>= 2/4` | PASS (2/4) | PASS (2/4) | PASS (2/4) | PASS (2/4) | **FAIL (1/4)** | PASS (2/4) | PASS (2/4) |
| **Composite Score (0–100)** | *(informational)* | **37.52** | **42.56** | **37.33** | **75.20** | **13.70** | **57.52** | **36.44** |
| **Final Gate Outcome** | **ALL PASS** | **FAILED** | **FAILED** | **FAILED** | **FAILED** | **INSUFFICIENT_SAMPLE / FAILED** | **FAILED** | **FAILED** |

*\*Note on `H3` `parameter_stability`: The automated check `isolated_peak = (pos_neighbors == 1 and total >= 3)` returned `False` because `pos_neighbors = 0/5` (all 5 train parameter sets were net negative). That is worse than an isolated peak—there is no profitable region in-sample.*

---

## 2. Why `H3` and `H5` Do Not Override Mandatory Gates

1. **`EXP-WADE-V2-H3` (Composite `75.20`):** Fails `overall_sized_max_drawdown` (`29.60% > 20%`). Additionally, it has `0/5` positive parameter combinations on `train`, loses money in `Fold 1` (`PF=0.4378`) and `Fold 2` (`PF=0.9668`), loses money overall on `BNBUSDT` (`0.8013`) and `BTCUSDT` (`0.9766`), and derives its high composite score from `43` OOS trades (`10–11` per symbol).
2. **`EXP-WADE-V2-H5` (Composite `57.52`):** Fails `overall_sized_max_drawdown` (`25.64% > 20%`). Additionally, it fails `conservative` cost sensitivity (`sized_PF = 0.9903`, `exp = -0.000069`, `DD = 32.51%`), loses money on `BNBUSDT` (`0.9868`) and `BTCUSDT` (`0.8527`), loses money in `17–24 UTC` (`sized_PF = 0.9083`), and concentrates 100% of its net profit in `00–08 UTC` (`+21.43%`).

**Gate Conclusion:** **0 of 7** variants pass all mandatory promotion gates. All 7 remain **FAILED** (with `H4` also **INSUFFICIENT_SAMPLE** on OOS).
