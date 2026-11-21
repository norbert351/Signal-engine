# 06 — Pre-Registered Experiment Registry & Statistical Methodology

**Registration Timestamp:** 2026-11-21 (frozen **before** implementing or evaluating treatment variants)  
**Target Strategy:** `MB-VOLATILITY-01:1h_LONG` (entry, stop-loss, target, direction, and event identity remain **unchanged** across all experiments).

---

## 1. Chronological Partitions (`1h` Universe: `2025-11-20` .. `2026-11-20`)
- **Train (`50%`, `2025-11-20`..`2026-05-21`):** Parameter estimation (median ATR%, severity thresholds, causal correlation baselines).
- **Validation (`25%`, `2026-05-22`..`2026-08-21`):** Model comparison across pre-registered treatments (`24h` embargo + exit purging).
- **Untouched Final Test (`25%`, `2026-08-22`..`2026-11-20`):** Final independent evaluation (never used for selection).
- **Rolling Walk-Forward:** `90d train / 30d val / 30d test`, `30d` step, `24h` embargo, boundary trade purging.

---

## 2. Pre-Registered Experiments (`11` Configurations)

| Experiment ID | Role | Hypothesis / Control Mechanism | Failure Criteria |
| --- | --- | --- | --- |
| `EXP-00-BASELINE` | Control | Original `MB-VOLATILITY-01:1h_LONG` (`maxConcurrent=5`, `onePerSymbol=true`, `1.0%` risk, `2`-loss `12h` cooldown) | Reference baseline (`27.58%` DD) |
| `EXP-01-CLUSTER-DETECT-ONLY` | Control | Attach causal crash-cluster IDs & severity without blocking or resizing | Must match `EXP-00` PnL identically |
| `EXP-02A-CLUSTER-CAP-1` | Treatment | Limit simultaneous open positions per crash cluster to `1` | `avgNetR` collapses or `DD > 20%` |
| `EXP-02B-CLUSTER-CAP-2` | Treatment | Limit simultaneous open positions per crash cluster to `2` | `DD > 20%` or `OOS PF < 1.15` |
| `EXP-03A-CLUSTER-BUDGET-1R` | Treatment | Cap total initial risk per active cluster at `1.00R` (`1.0%` equity) | `DD > 20%` or `PF < 1.0` |
| `EXP-03B-CLUSTER-BUDGET-15R` | Treatment | Cap total initial risk per active cluster at `1.50R` (`1.5%` equity) | `DD > 20%` or `PF < 1.0` |
| `EXP-04-SEQ-COOLDOWN-4H` | Treatment | Allow at most `1` new entry per cluster every `4` hours | `DD > 20%` or expectancy loss |
| `EXP-05-VOL-SIZING` | Treatment | Causal ATR%-normalized sizing clamped to `[0.25, 1.00]` × `1.0%` | `DD > 20%` or `OOS PF < 1.15` |
| `EXP-06-CORR-EXPOSURE` | Treatment | Correlation-aware risk scaling `1 / sqrt(1 + avgCorr * openSameDir)` | `DD > 20%` or `OOS PF < 1.15` |
| `EXP-07-CLUSTER-COOLDOWN` | Treatment | `6h` cluster-wide entry cooldown after a `HIGH`/`EXTREME` cluster loss | `DD > 20%` or expectancy loss |
| `EXP-08-COMBINED` | Treatment | Combine `maxPerCluster=2` + `1.50R` cluster budget + causal vol sizing `[0.35, 1.0]` | Any qualification gate fails |

---

## 3. Multiple-Testing & Dependence Methodology
- **Original 6 hypothesis families:** Bonferroni $\alpha = 0.05 / 6 = 0.008333$.
- **Additional risk-control treatments (`9` non-control treatments):** Combined family-wise Bonferroni $\alpha_{\text{global}} = 0.05 / 15 = 0.003333$ (and local $\alpha_{\text{risk}} = 0.05 / 9 = 0.005556$).
- **Statistical Inference:** `analyzeTradeDependence` (4h cluster window, ICC-adjusted `N_eff`, cluster-level 95% CI, deterministic chronological block bootstrap). Any variant whose cluster 95% CI spans zero is reported as **not statistically proven**.
- **All variants (including failed ones) remain permanently recorded.**
