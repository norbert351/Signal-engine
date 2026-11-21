# 04 — Sequential Entry and Event-Level Controls

---

## 1. Entry-Order Expectancy Analysis (`EXP-00-BASELINE`, `183` Accepted Trades)

| Cluster Entry Order | Trades | Win Rate | Avg Net R | Profit Factor |
| --- | ---: | ---: | ---: | ---: |
| `1st` entry in cluster | 76 | 48.68% | +0.0751R | 1.1505 |
| `2nd` entry in cluster | 40 | 47.50% | +0.0420R | 1.0764 |
| `3rd+` entries in cluster | 67 | 53.73% | +0.1340R | 1.2848 |

**Key Empirical Insight:** Subsequent (`3rd+`) entries within a developing shock cluster do **not** have worse individual-trade expectancy (`+0.1340R`, PF `1.2848`); rather, they create **correlated portfolio drawdown** (`27.58%`) when all 5 positions stop out together during a second crash leg.

---

## 2. Sequential Spacing & Cluster Cooldown Controls
- **`EXP-04-SEQ-COOLDOWN-4H` (`1` entry per `4h` per cluster):**
  - Accepted trades dropped to `76` (`235` rejected), cutting Max DD to `15.81%`, but reduced `avgNetR` to `+0.0751R`, dropped untouched `TestPF` to `0.9633`, and failed the `>= 100` trade sample gate (`INSUFFICIENT_SAMPLE`).
- **`EXP-07-CLUSTER-COOLDOWN` (`6h` cooldown after `HIGH`/`EXTREME` cluster loss):**
  - Rejected only `2` additional trades (`181` accepted), reduced PF to `1.1483`, and left Max DD unchanged at `27.58%`.

**Conclusion:** Hard `4h` sequential entry spacing destroys sample size and untouched test expectancy; `6h` post-loss cluster cooldown is ineffective. Capping concurrent cluster exposure (`maxPerCluster=2` / `1.50R` budget) is superior to sequential time blocking.
