# 01 — Baseline Reproduction (`research/five-strategy-failure-analysis`)

**Branch:** `research/five-strategy-failure-analysis` (from `research/multi-strategy-predictive-alpha` @ `40185abc2138918b79468871ae7d7f8f94633c89`)  
**Dataset:** `extended_crypto_19_dataset_v2.json` (`SHA-256: b1aaea032388c82baafb9759247f5e42e878f4be77cbdcbd0b6f1127931459c6`)  
**Script:** [run_five_strategy_failure_diagnosis.mjs](file:///home/deploy/Signal-engine/scripts/run_five_strategy_failure_diagnosis.mjs)  
**Artifact:** [diagnosis_report.json](file:///home/deploy/Signal-engine/artifacts/five-strategy-failure-analysis/diagnosis_report.json)

---

## Exact Baseline Reproduction (`cost-v2-20bps`)

| Strategy ID | Accepted (Expected / Actual) | Overall PF (Exp / Act) | OOS PF (Exp / Act) | `N_eff` (Exp / Act) | Return (%) | Max DD (%) | Max Loss Streak |
| :--- | :---: | :---: | :---: | :---: | ---: | ---: | ---: |
| `ALPHA-TREND-PULLBACK-V1` | 2,187 / **2,187** | 0.8274 / **0.8274** | 0.8498 / **0.8498** | 1,347 / **1,347** | -92.14% | 94.77% | 22 |
| `ALPHA-LIQUIDITY-SWEEP-V1` | 499 / **499** | 0.6743 / **0.6743** | 0.8387 / **0.8387** | 366 / **366** | -66.92% | 66.99% | 17 |
| `ALPHA-BREAKOUT-RETEST-V1` | 1,924 / **1,924** | 0.7708 / **0.7708** | 0.8732 / **0.8732** | 1,082 / **1,082** | -96.63% | 97.10% | 19 |
| `ALPHA-SR-REJECTION-V1` | 2,292 / **2,292** | 0.7395 / **0.7395** | 0.7672 / **0.7672** | 1,339 / **1,339** | -98.98% | 99.22% | 23 |
| `ALPHA-VOL-COMPRESSION-V1` | 635 / **635** | 0.7168 / **0.7168** | 0.9191 / **0.9191** | 335 / **335** | -71.05% | 76.98% | 24 |

All 20 baseline figures match to 4 decimal places.
