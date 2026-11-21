# 07 — Independent Validation Design

---

## 1. Chronological 3-Way Partitioning (No Random Split, `24h` Embargo + Exit Purging)
To prevent the prior `70/30` OOS window (`~2026-08-02`..`2026-11-20`) from silently becoming training data:

| Partition | Date Range (UTC) | Purpose | Embargo / Purging |
| --- | --- | --- | --- |
| **Train (50%)** | `2025-11-20` .. `2026-05-22` | Estimate `baselineAtrPct` (`1.0816%`) & severity thresholds | Trades exiting after `valStart` purged |
| **Validation (25%)** | `2026-05-23` .. `2026-08-21` | Compare pre-registered risk controls | `24h` embargo before & after; exits after `testStart` purged |
| **Untouched Test (25%)** | `2026-08-22` .. `2026-11-20` | Final independent evaluation | `24h` embargo; never used for tuning |

---

## 2. Critical Empirical Finding Across Partitions

| Experiment | Train (`n` / PF / DD) | Validation (`n` / PF / DD) | Untouched Test (`n` / PF / DD) | Legacy 70/30 OOS (`n` / PF) |
| --- | --- | --- | --- | --- |
| `EXP-00-BASELINE` | 81 / 0.8724 / 22.94% | 50 / 2.3819 / 5.70% | 48 / 1.2327 / 11.29% | 57 / 1.6581 |
| `EXP-02B-CLUSTER-CAP-2` | 46 / 0.8666 / 14.28% | 39 / 2.4193 / 5.70% | 29 / **1.0226** / 10.01% | 38 / 1.6095 |
| `EXP-03B-CLUSTER-BUDGET-15R` | 46 / 0.8666 / 12.56% | 39 / 2.4193 / 5.17% | 29 / **1.0226** / 8.06% | 38 / 1.6095 |
| `EXP-05-VOL-SIZING` | 81 / 0.8724 / 20.88% | 50 / 2.3819 / 4.68% | 48 / 1.2327 / 9.04% | 57 / 1.6581 |
| `EXP-08-COMBINED` | 46 / 0.8666 / 12.08% | 39 / 2.4193 / 4.27% | 29 / **1.0226** / 8.65% | 38 / 1.6095 |

**Honest Limitation Exposed:** The `70/30` OOS PF (`1.6095–1.6581`) was strongly lifted by the `Validation` window (`2026-05`..`2026-08`, `PF 2.38–2.42`). On the **Untouched Final Test** (`2026-08-22`..`2026-11-20`), `EXP-02B`/`EXP-03B`/`EXP-08` have only `29` accepted trades (`< 30`) and `PF = 1.0226`, while `Train` (`2025-11`..`2026-05`) was negative (`PF 0.8666–0.8724`).
