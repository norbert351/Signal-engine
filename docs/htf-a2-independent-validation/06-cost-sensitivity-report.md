# 06 — Cost Sensitivity Report (`BFG_SL_MIN15__R6`)

Evaluated across all existing cost models (`cost-model.ts`) on `BFG_SL_MIN15__R6` (`334` accepted trades, `70` OOS trades):

| Cost Model | Gross Expectancy (R) | Net Expectancy (R) | Overall PF | OOS PF | Max DD (%) |
| :--- | ---: | ---: | ---: | ---: | ---: |
| `cost-v0-zero` | +0.2161 | +0.2161 | 1.4206 | 2.0234 | 16.19% |
| `cost-v1-10bps` | +0.2161 | +0.1866 | 1.3519 | 1.9318 | 17.97% |
| `cost-v2-20bps` (Primary) | +0.2161 | **+0.1760** | **1.3271** | **1.8966** | **18.45%** |
| `cost-v3-30bps` | +0.2161 | +0.1560 | 1.2834 | 1.8371 | 19.55% |
| `cost-v4-50bps` (Stressed) | +0.2161 | +0.1064 | 1.1838 | 1.7021 | 23.23% |
| `cost-v2-tiered` | +0.2161 | +0.1665 | 1.3062 | 1.8745 | 19.10% |

**Conclusion:** Unlike the original baseline (which broke below `PF 1.0` at `50 bps`), `BFG_SL_MIN15__R6` remains profitable across **`10`, `20`, `30`, `50 bps`**, and `cost-v2-tiered` (`PF >= 1.1838`, `OOS PF >= 1.7021`).
