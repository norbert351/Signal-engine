# 02 — Common Failure Attribution (`0 bps` vs `20 bps`)

## 1. Lifecycle & Cost-Drag Decomposition

| Strategy ID | Win Rate | Gross Exp (R) | Net Exp (R) | Cost Drag / Trade (R) | Cost % of Net Loss | Avg Win (R) | Avg Loss (R) | Hold (h) | Time-to-MFE / MAE (h) | `0 bps` PF |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `ALPHA-TREND-PULLBACK-V1` | 35.57% | +0.0217 | -0.1223 | 0.1440 | 117.78% | +1.6475 | -1.0995 | 15.65 | 9.35 / 9.83 | 1.0334 |
| `ALPHA-LIQUIDITY-SWEEP-V1` | 31.46% | -0.0971 | -0.2443 | 0.1472 | 60.25% | +1.6076 | -1.0945 | 14.11 | 7.94 / 8.99 | 0.8508 |
| `ALPHA-BREAKOUT-RETEST-V1` | 34.46% | +0.0112 | -0.1756 | 0.1868 | 106.39% | +1.7139 | -1.1691 | 11.43 | 6.88 / 7.60 | 1.0166 |
| `ALPHA-SR-REJECTION-V1` | 34.34% | +0.0147 | -0.2055 | 0.2202 | 107.16% | +1.6991 | -1.2015 | 9.19 | 6.17 / 5.86 | 1.0221 |
| `ALPHA-VOL-COMPRESSION-V1` | 32.91% | -0.0442 | -0.2160 | 0.1718 | 79.52% | +1.6612 | -1.1370 | 11.09 | 6.22 / 7.06 | 0.9318 |

---

## 2. Two Distinct Root Causes of Failure

1. **Intrinsic Negative Gross Edge (`LIQUIDITY-SWEEP` & `VOL-COMPRESSION`):** Even at `0 bps` friction, both strategies lose money (`PF = 0.8508` and `0.9318`, `avgGrossR = -0.0971R` and `-0.0442R`). Their entry signals lack predictive power.
2. **Near-Zero Gross Edge Destroyed by Cost-to-Stop Ratio (`TREND-PULLBACK`, `BREAKOUT-RETEST`, `SR-REJECTION`):** At `0 bps`, gross expectancy is barely above zero (`+0.0112R` to `+0.0217R`, `PF = 1.0166–1.0334`). Because `1h` stop distances are tight (~`1%`), `cost-v2-20bps` round-trip costs consume **`0.144R` to `0.220R` per trade** (>100% of total net losses), turning marginal noise into severe negative expectancy.
