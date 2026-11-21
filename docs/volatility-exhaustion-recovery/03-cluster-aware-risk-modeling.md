# 03 — Cluster-Aware Portfolio Exposure Modeling

**Implementation:** [cluster-risk-engine.ts](file:///home/deploy/Signal-engine/packages/core/src/cluster-risk-engine.ts) (`simulateClusterAwarePortfolio`)  
**Invariant:** `actualUserAccountExposureKnown = false` (all exposure metrics are hypothetical and advisory).

---

## 1. Baseline Exposure Audit (`EXP-00-BASELINE`)
Under the original portfolio rules (`maxConcurrent = 5`, `onePerSymbol = true`, `1.0%` risk/trade, `2`-loss `12h` cooldown):
- **Max Simultaneous Positions:** `5` (`5.0%` aggregate initial risk)
- **Max Simultaneous Positions in One Cluster:** `5` (`5.00R` cluster risk!)
- **Observed Max Drawdown:** `27.58%` (`> 20%` gate) — caused by synchronous `5`-position stops during secondary crash legs.

---

## 2. Isolated Risk-Control Comparison (`cost-v2-20bps`, Full Sample)

| Experiment | Accepted | Rejected | Max Cluster Risk | Full PF | Avg Net R | Compounded Ret | Max DD |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `EXP-00-BASELINE` | 183 | 128 | 5.00R | 1.1790 | +0.0894R | +16.24% | 27.58% |
| `EXP-01-CLUSTER-DETECT-ONLY` | 183 | 128 | 5.00R | 1.1790 | +0.0894R | +16.24% | 27.58% |
| `EXP-02A-CLUSTER-CAP-1` | 79 | 232 | 1.00R | 1.1896 | +0.0936R | +7.07% | 14.92% |
| `EXP-02B-CLUSTER-CAP-2` | 118 | 193 | 2.00R | 1.1701 | +0.0863R | +9.78% | 19.44% |
| `EXP-03A-CLUSTER-BUDGET-1R` | 79 | 232 | 1.00R | 1.1896 | +0.0936R | +7.07% | 14.92% |
| `EXP-03B-CLUSTER-BUDGET-15R` | 118 | 193 | 1.50R | 1.1701 | +0.0863R | +8.49% | 17.19% |
| `EXP-06-CORR-EXPOSURE` | 183 | 128 | 2.47R | 1.1790 | +0.0894R | +13.49% | 22.04% |
| `EXP-07-CLUSTER-COOLDOWN` | 181 | 130 | 5.00R | 1.1483 | +0.0749R | +13.05% | 27.58% |
| `EXP-08-COMBINED` | 118 | 193 | 1.50R | 1.1701 | +0.0863R | +8.86% | 15.93% |

**Finding:** Capping simultaneous cluster exposure (`EXP-02B`, `EXP-03B`, `EXP-08`) reduces maximum drawdown from `27.58%` to `15.93%–19.44%` while preserving per-trade expectancy (`+0.0863R` vs `+0.0894R`). Over-tightening to `1.00R` (`EXP-02A`/`03A`) cuts accepted trades to `79` (`< 100` gate, `INSUFFICIENT_SAMPLE`).
