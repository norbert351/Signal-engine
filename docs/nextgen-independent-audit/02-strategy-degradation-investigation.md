# 02. Critical Investigation: The 14 Strategy Classifications

**Sources Inspected:**
- `research/next_generation_intelligence/continuous_validation_report.json` (`v1`)
- `research/signal_quality/validation_results.json` (8 Signal Quality variants, `evaluatedAt: 2026-11-30T17:54:27Z`)
- `research/crypto_next_generation/track_b_swing_results.json` (6 Track B Swing strategies, `evaluatedAt: 2026-11-29T22:58:21Z`)
- `packages/core/src/nextgen-continuous-validation.ts` (`detectStrategyDegradation`)
- `scripts/run_nextgen_continuous_validation.py` (`classify_strategy_degradation`)

## 1. Executive Finding

**None of the 7 `CRITICAL` classifications represent a previously qualified live/shadow strategy that lost an edge.**  
All 14 strategies have `qualified = false` and `status = "DISABLED"`. The `v1` classifier in `scripts/run_nextgen_continuous_validation.py` evaluated static historical backtest summaries (`overallPf20bps`, `maxDrawdownPct20bps`, `oosExp20bps`, `oosCalibration`) without checking:
1. Whether the strategy **ever qualified** (`qualified = false` / `NEVER_QUALIFIED` vs proven-edge degradation).
2. The platform's own **`oosTrades >= 30`** statistical sufficiency gate (it used `oosTrades < 15`, allowing 4 under-sampled strategies to be labeled `CRITICAL` or `HEALTHY`).
3. Whether **OOS performance actually deteriorated vs train/validation** (causing `NX-SWING-4H-OB-MITIGATION-V1` with **positive OOS expectancy `+0.1417R`** and `oosPf20bps = 1.2377` to be labeled `CRITICAL` solely due to full-sample drawdown `30.39%`).

## 2. Complete 14-Strategy Classification Audit Table

| Strategy | v1 Status | Qualified? | Total / OOS (`nEff`) | Train/Val -> OOS Exp (20bps) | Overall PF / OOS PF | Max DD | Cluster 95% CI (`pValue`) | Triggered v1 Rules | Data Sufficiency (`OOS>=30`) | Audit Assessment |
|---|---|---|---|---|---|---|---|---|---|---|
| `SQ-INTRA-1H-BOS-RETEST-V1` | `CRITICAL` | `false` | 315 / 77 (`309.8`) | -0.1028 -> -0.2168 | 0.8105 / 0.6848 | 36.71% | [-0.2801, 0.0266] (`1.0`) | `NEGATIVE_OOS_EXPECTANCY`, `LOW_PF`, `EXCESS_DRAWDOWN` | Adequate | Never had edge (`trainVal < 0`, 11 failed gates) |
| `SQ-INTRA-1H-SWEEP-REV-V1` | `CRITICAL` | `false` | 2151 / 510 (`2083.4`) | -0.1388 -> -0.1406 | 0.7972 / 0.7904 | 96.56% | [-0.1999, -0.076] (`1.0`) | `NEGATIVE_OOS_EXPECTANCY`, `LOW_PF`, `EXCESS_DRAWDOWN` | Adequate | Never had edge (CI strictly negative, 11 failed gates) |
| `SQ-INTRA-1H-VOL-EXP-V1` | `DEGRADED` | `false` | 148 / 47 (`144.6`) | +0.3929 -> +0.0329 | 1.4728 / 1.0500 | 7.48% | [-0.0265, 0.4744] (`0.1338`) | `CALIBRATION_BELOW_BASELINE:0.2438>0.2309` | Adequate | Genuine train->OOS decay (-0.36R) + weak OOS calibration |
| `SQ-SWING-4H-BOS-RETEST-V1` | `CRITICAL` | `false` | 191 / 37 (`187.7`) | +0.0158 -> -0.1821 | 0.9699 / 0.7460 | 16.97% | [-0.2555, 0.2569] (`1.0`) | `NEGATIVE_OOS_EXPECTANCY`, `SUB_1_PF` | Adequate | Never qualified; OOS negative (-0.1821R, 9 failed gates) |
| `SQ-SWING-4H-DAILY-PULLBACK-V1` | `WATCH` | `false` | 485 / 123 (`481.6`) | +0.1098 -> +0.1131 | 1.1681 / 1.1750 | 18.44% | [0.0321, 0.342] (`0.0272`) | None (`DD 18.44% > 15%`) | Adequate | Stable positive OOS; failed only Bonferroni (`0.0272 > 0.00625`) |
| `SQ-SWING-4H-FVG-MITIGATION-V1` | `CRITICAL` | `false` | 374 / 87 (`371.5`) | +0.0146 -> -0.0490 | 0.9997 / 0.9305 | 32.22% | [-0.187, 0.1504] (`1.0`) | `SUB_BREAKEVEN_OOS_EXPECTANCY`, `SUB_1_PF`, `EXCESS_DRAWDOWN` | Adequate | Never qualified; negative OOS & high full-sample DD |
| `SQ-SWING-1D-VOL-EXP-TREND-V1` | `HEALTHY` | `false` | 69 / 20 (`69.0`) | +0.2151 -> +0.4470 | 1.4709 / — | 9.97% | — | None | **INSUFFICIENT (`20 < 30`)** | **Misclassified `HEALTHY`** — OOS `n=20 < 30` |
| `SQ-SWING-1D-SWEEP-CONT-V1` | `HEALTHY` | `false` | 56 / 15 (`55.8`) | +0.3206 -> +0.1326 | 1.6139 / 1.3336 | 5.13% | [-0.1031, 0.5926] (`0.1522`) | None | **INSUFFICIENT (`15 < 30`)** | **Misclassified `HEALTHY`** — OOS `n=15 < 30` |
| `NX-SWING-4H-MS-BOS-V1` | `CRITICAL` | `false` | 91 / 22 (`89.4`) | +0.0242 -> -0.1742 | 0.9676 / 0.7661 | 12.34% | [-0.3358, 0.3587] (`0.8248`) | `NEGATIVE_OOS_EXPECTANCY`, `SUB_1_PF` | **INSUFFICIENT (`22 < 30`)** | **False `CRITICAL`** — OOS `n=22 < 30`, CI `[-0.336, +0.359]` |
| `NX-SWING-4H-EMA-TREND-V1` | `DEGRADED` | `false` | 507 / 123 (`503.0`) | +0.0473 -> -0.0562 | 1.0323 / 0.9203 | 20.41% | [-0.0753, 0.1989] (`0.4044`) | `SUB_BREAKEVEN_OOS_EXPECTANCY`, `EXCESS_DRAWDOWN:20.41%` | Adequate | Never qualified; OOS decayed below breakeven |
| `NX-SWING-4H-OB-MITIGATION-V1` | `CRITICAL` | `false` | 372 / 84 (`369.9`) | -0.0430 -> +0.1417 | 0.9980 / 1.2377 | 30.39% | [-0.1615, 0.1808] (`1.0`) | `SUB_1_PF:0.998`, `EXCESS_DRAWDOWN:30.39%` | Adequate | **Defective `CRITICAL`** — OOS was `+0.1417R` (`PF 1.2377`), higher than train/val (`-0.043R`) |
| `NX-SWING-4H-STAGE-REV-V1` | `CRITICAL` | `false` | 639 / 178 (`630.0`) | +0.0034 -> -0.1301 | 0.9533 / 0.8256 | 32.46% | [-0.1628, 0.0839] (`1.0`) | `NEGATIVE_OOS_EXPECTANCY`, `SUB_1_PF`, `EXCESS_DRAWDOWN` | Adequate | Never qualified; OOS negative & high DD |
| `NX-SWING-1D-DONCHIAN-TREND-V1` | `HEALTHY` | `false` | 108 / 33 (`107.2`) | +0.1767 -> +0.5238 | 1.4694 / 1.9648 | 9.03% | [0.0041, 0.6449] (`0.0600`) | None | Adequate (`33 >= 30`) | Positive OOS, never qualified (`p=0.0600 > 0.004167`); `EXP-10` `OWNER_APPROVED` |
| `NX-SWING-1D-PULLBACK-SWING-V1` | `HEALTHY` | `false` | 99 / 28 (`98.8`) | +0.2221 -> +0.0451 | 1.3405 / 1.0742 | 8.27% | [-0.0922, 0.4536] (`0.2312`) | None | **INSUFFICIENT (`28 < 30`)** | **Misclassified `HEALTHY`** — OOS `n=28 < 30` |

## 3. Logic Audit Answers (Section 5.3)

1. **Sample Sufficiency:** `v1` enforced `oosTrades < 15` (Python) and `n < 20` (TS), violating the platform's `oosTrades >= 30` gate. Four strategies (`15`, `20`, `22`, `28` OOS trades) received non-`INSUFFICIENT` labels.
2. **Baseline & Strategy-State Conflation:** `v1` did not separate `NEVER_QUALIFIED` (`qualified = false`) from previously qualified strategies that degraded, nor did it compare OOS metrics against train/val baselines.
3. **Full-Sample vs OOS Mixing:** `v1` used `overallPf20bps` and `maxDrawdownPct20bps` (full-sample) alongside `oosExp20bps`, misclassifying `NX-SWING-4H-OB-MITIGATION-V1` (`+0.1417R` OOS) as `CRITICAL`.
4. **Confidence Intervals & Multiple Testing:** `v1` ignored `clusterCi95` and `pValue`.
5. **Historical Replay:** Replaying `v1` confirmed it returns `CRITICAL` on `oosTrades = 22` (`REPLAY-LOW-N`) and `HEALTHY` on `oosTrades = 15` (`REPLAY-LOW-H`), proving the sample-size defect. (Replay is bounded to frozen JSON summaries and synthetic edge cases; trade-by-trade timestamps are not stored in `validation_results.json`.)

## 4. Required Remediation

- Enforce `minOosSamples = 30` (both TS `detectStrategyDegradation` and Python `classify_strategy_degradation`).
- Add `edgeHistoryState`: `INSUFFICIENT_EVIDENCE` | `NO_PROVEN_EDGE` (`qualified == false`) | `PROVEN_EDGE_INTACT` | `PROVEN_EDGE_DEGRADED`.
- Evaluate OOS PF (`oosPf20bps` when available) and OOS expectancy vs train/val baseline instead of flagging positive-OOS strategies as `CRITICAL` from full-sample drawdown.
