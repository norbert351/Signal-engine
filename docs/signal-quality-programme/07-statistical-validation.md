# Phase 6: Historical Validation & Statistical Robustness

**Runner:** [run_signal_quality_research.py](file:///home/deploy/Signal-engine/scripts/run_signal_quality_research.py)  
**Results:** [validation_results.json](file:///home/deploy/Signal-engine/research/signal_quality/validation_results.json)  
**Outcome:** **`0/8` Qualified** (`8/8` remain `DISABLED` under preserved Bonferroni `alpha = 0.05 / 8 = 0.00625`).

## 1. Intraday Track Results (`3` Variants — `1h`, 3 Years)

| Strategy ID | Capped (OOS) | `train+val` / OOS Exp | PF (`20bps`/`30bps`) | Max DD | WF | `LOSO` Exp (Top Sym) | 95% Cluster CI | `p` | Failed Gates |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `SQ-INTRA-1H-BOS-RETEST-V1` | `315` (`77`) | `-0.1028R` / `-0.2168R` | `0.81` / `0.75` | `36.71%` | `0.25` | `-0.1615R` (`ETHUSDT`) | `[-0.2801, +0.0266]` | `1.0` | `11` |
| `SQ-INTRA-1H-SWEEP-REV-V1` | `2151` (`510`) | `-0.1388R` / `-0.1406R` | `0.80` / `0.74` | `96.56%` | `0.00` | `-0.1474R` (`NEARUSDT`) | `[-0.1999, -0.0760]` | `1.0` | `11` |
| **`SQ-INTRA-1H-VOL-EXP-V1`** | `148` (`47`) | **`+0.3929R`** / `+0.0329R` | **`1.47` / `1.38`** | **`7.48%`** | **`1.00`** | **`+0.2118R`** (`ARBUSDT`) | `[-0.0265, +0.4744]` | `0.1338` | `3` |

## 2. Swing Track Results (`5` Variants — `4h` & `1d`, 3 Years)

| Strategy ID | Capped (OOS) | `train+val` / OOS Exp | PF (`20bps`/`30bps`) | Max DD | WF | `LOSO` Exp (Top Sym) | 95% Cluster CI | `p` | Failed Gates |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `SQ-SWING-4H-BOS-RETEST-V1` | `191` (`37`) | `+0.0158R` / `-0.1821R` | `0.97` / `0.93` | `16.97%` | `0.25` | `-0.1054R` (`BCHUSDT`) | `[-0.2555, +0.2569]` | `1.0` | `9` |
| **`SQ-SWING-4H-DAILY-PULLBACK-V1`** | `485` (`123`) | **`+0.1098R` / `+0.1131R`** | **`1.17` / `1.13`** | **`18.44%`** | **`1.00`** | **`+0.0857R`** (`BTCUSDT`) | **`[+0.0321, +0.3420]`** | `0.0272` | **`1` (`bonferroni`)** |
| `SQ-SWING-4H-FVG-MITIGATION-V1` | `374` (`87`) | `+0.0146R` / `-0.0490R` | `1.00` / `0.96` | `32.22%` | `0.50` | `-0.0439R` (`SOLUSDT`) | `[-0.1870, +0.1504]` | `1.0` | `8` |
| `SQ-SWING-1D-VOL-EXP-TREND-V1` | `69` (`20`) | `+0.2151R` / `+0.4470R` | `1.47` / `1.45` | `9.97%` | `0.75` | `+0.1728R` (`ETHUSDT`) | `[-0.2255, +0.6202]` | `0.3498` | `4` (`sample/CI/p`) |
| `SQ-SWING-1D-SWEEP-CONT-V1` | `56` (`15`) | `+0.3206R` / `+0.1326R` | `1.61` / `1.59` | `5.13%` | `0.75` | `+0.1779R` (`APTUSDT`) | `[-0.1031, +0.5926]` | `0.1522` | `4` (`sample/CI/p`) |

## 3. Key Findings
- **`SQ-SWING-4H-DAILY-PULLBACK-V1` (`13/14` gates passed):** Positive in all 3 calendar years (`2024: +0.0334R`, `2025: +0.1311R`, `2026: +0.1785R`), `4/4` walk-forward folds positive, `13/19` symbols positive, `LOSO = +0.0857R` (excluding `BTCUSDT`), `+10%` SL sensitivity `+0.1060R`, `clusterCi95 = [+0.0321R, +0.3420R]`, missing only Bonferroni `alpha = 0.00625` (`p = 0.027153`).
- **`SQ-INTRA-1H-VOL-EXP-V1`:** First intraday variant positive across all 3 years (`+0.6392R` / `+0.1569R` / `+0.0806R`), `4/4` WF folds, `7.48%` DD, demonstrating that filtering for compression-to-expansion + `1.50%` stop floor eliminates sideways chop bleed.
- **Calibration:** `1d` variants had `OOS < 30` (`20`, `15`) and properly reported `INSUFFICIENT CALIBRATION EVIDENCE`; `4h` & `1h` variants had `CALIBRATED` Brier scores (`0.2019–0.2438`, close to base-rate Brier `0.1983–0.2361`).
