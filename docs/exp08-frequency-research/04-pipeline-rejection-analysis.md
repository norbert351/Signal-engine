# 04 — Pipeline Rejection Analysis (`EXP-08`)

This funnel traces all `166,022` evaluated post-warmup symbol-bars in `extended_crypto_19_dataset_v2.json` through the exact frozen `EXP-08` detection and cluster-risk pipeline ([run_exp08_frequency_research.mjs](file:///home/deploy/Signal-engine/scripts/run_exp08_frequency_research.mjs)).

---

## 1. End-to-End Opportunity Funnel

| Stage | Count | % of Evaluated Bars | Stage Retention |
| :--- | ---: | ---: | ---: |
| Evaluated 1h symbol-bars (`idx >= 21`) | 166,022 | 100.000% | — |
| Condition A: `trPrev >= 2.2 * atrPrev` | 5,002 | 3.013% | — |
| Condition B: `volZPrev >= 2.0` | 12,133 | 7.308% | — |
| Condition C: `move3Prev <= -3.0 * atrPrev` | 1,361 | 0.820% | — |
| Condition D: `prev.close < prev.open` | 82,831 | 49.892% | — |
| **Shock-Down Events (`A && B && C && D`)** | **516** | **0.311%** | — |
| Stabilization Events (unconditional `curr`) | 40,832 | 24.594% | — |
| **Shock-Down + Stabilization** | **312** | **0.188%** | **60.47% of shock-downs** |
| Rejected: ATR / Vol Window / Data Quality / Invalid Risk | 0 | 0.000% | 100.00% |
| **Raw Qualifying Setups** | **312** | **0.188%** | **100.00% of shock+stab** |
| Unresolved or Ambiguous (`outcome-v3`) | 1 | 0.001% | 99.68% |
| Eligible for Cluster-Risk Portfolio | 311 | 0.187% | — |
| Rejected by Cluster-Risk Constraints (`max_per_cluster`) | 193 | 0.116% | 62.06% rejected |
| **Final Accepted Hypothetical Candidates** | **118** | **0.071%** | **37.94% of resolved** |

---

## 2. Where Opportunities Disappear

1. **Primary Entry Bottleneck — 3-Bar Extension (`move3Prev <= -3.0 * atrPrev`):** Passes only **`0.820%`** (`1,361 / 166,022`) of bars. Combined with `trPrev >= 2.2 * ATR` (`3.013%`), `volZPrev >= 2.0` (`7.308%`), and bearish close (`49.892%`), only **`516`** shock-down bars survive (`0.311%`).
2. **Stabilization Filter:** Passes **`60.47%`** (`312 / 516`) of shock-down events (nearly `2.5×` higher than the unconditional `24.59%` base rate, reflecting short-term mean-reversion bounces after extreme selloffs).
3. **Portfolio / Cluster-Risk Gating:** **`100%` of the `193` cluster-risk rejections** are caused by **`max_per_cluster = 2`** (correlated altcoins firing in the same shock cluster), reducing `311` resolved setups to `118` accepted candidates. (`max_concurrent_positions`, `one_per_symbol`, `symbol_loss_cooldown`, and `cluster_risk_budget_exhausted` each triggered `0` times after `max_per_cluster`.)
