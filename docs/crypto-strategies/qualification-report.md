# Phase 2 Crypto Strategy Qualification Report

**Generated:** `2026-11-29T19:12Z`  
**Dataset:** `signal_engine_staging` (`19` enabled `binance_usdm` crypto perpetuals; `1m` intrabar resolution + `15m`/`1h`/`4h`/`1d`)  
**Specs:** [crypto_strategy_specs.json](file:///home/deploy/Signal-engine/research/crypto_strategy_specs.json) (`12/12` pre-registered variants)  
**Raw Results:** [crypto_kb_qualification_results.json](file:///home/deploy/Signal-engine/research/crypto_kb_qualification_results.json)  
**Parity:** `CRYPTO_KB_PARITY_OK` (`48/48` fixtures, `12/12` strategies, `0` mismatches)

---

## 1. Executive Outcome

- **Strategies reaching `QUALIFIED`:** `0 / 12` (agent never sets `QUALIFIED`)
- **Strategies reaching `EXPERIMENTAL`:** `0 / 12`
- **Strategies reaching `SHADOW`:** `0 / 12`
- **Strategies remaining `DISABLED`:** `12 / 12`
- **New `SHADOW` experiments registered (Step 2.6):** `0` (per Section 4, no strategy met `train+validation > 0` expectancy; `EXP-08` and `EXP-09` remain untouched).

> **Honest Assessment:** Under realistic Binance USD-M taker, spread, ATR/liquidity-tiered slippage, and 8h funding costs (`cost-v2-20bps`), **all 12 pre-registered variants had negative cost-adjusted expectancy on `train+validation`** (`-0.0534R` to `-0.2307R`). Qualification gates were **not** lowered.

---

## 2. Qualification Matrix (All 12 Pre-Registered Variants)

| Strategy ID | `specHash` | Trades (OOS) | `train+val` Exp | OOS Exp | OOS PF | Overall PF (`20bps` / `30bps`) | Max DD | `N_eff` (Clusters) | Cluster 95% CI | WF Pos | Tier | Primary Fail Reasons |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `KB-MS-BOS-RETEST-1H` | `068e5134cf68ba45` | 1031 (372) | -0.0534R | +0.2936R | 1.6484 | 1.1361 / 1.0177 | 34.57% | 429 (354) | [-0.1260, +0.0928] | 0.75 | **DISABLED** | `train_val_exp<=0`, `DD>20%`, `param_sens` |
| `KB-MS-BOS-RETEST-4H` | `b0231eab157afd52` | 507 (184) | -0.1266R | +0.0296R | 1.0540 | 0.8695 / 0.7933 | 39.14% | 335 (321) | [-0.2355, -0.0052] | 0.25 | **DISABLED** | `train_val_exp<=0`, `OOS_PF<1.10`, `DD>20%` |
| `KB-SWEEP-BMS-15M` | `6f623820efdebddf` | 1367 (396) | -0.2300R | -0.1877R | 0.7193 | 0.6719 / 0.5561 | 95.59% | 364 (217) | [-0.3272, -0.1010] | 0.00 | **DISABLED** | `train_val_exp<=0`, `OOS_PF<1.10`, `DD>20%` |
| `KB-SWEEP-BMS-1H-ATR` | `0fabcf82ae4f1c57` | 1171 (368) | -0.1384R | +0.0463R | 1.0758 | 0.8777 / 0.7706 | 68.81% | 466 (385) | [-0.2369, -0.0138] | 0.25 | **DISABLED** | `train_val_exp<=0`, `OOS_PF<1.10`, `DD>20%` |
| `KB-OB-RTO-DIRECT-1H` | `a7ffa558ce9a85fe` | 602 (205) | -0.1370R | +0.0545R | 1.0908 | 0.8905 / 0.7603 | 43.85% | 310 (275) | [-0.2457, +0.0291] | 0.50 | **DISABLED** | `train_val_exp<=0`, `OOS_PF<1.10`, `DD>20%` |
| `KB-OB-FVG-CHOCH-1H` | `dc1d174c5b21b90d` | 573 (187) | -0.1735R | +0.1521R | 1.2772 | 0.8912 / 0.7798 | 45.43% | 280 (253) | [-0.1977, +0.0832] | 0.50 | **DISABLED** | `train_val_exp<=0`, `Ov_PF<1.0`, `DD>20%` |
| `KB-CTB-SR-PIN-1H` | `393317f76d085357` | 217 (67) | -0.2199R | -0.0517R | 0.9169 | 0.7610 / 0.6234 | 38.84% | 140 (129) | [-0.4110, -0.0105] | 0.25 | **DISABLED** | `train_val_exp<=0`, `OOS_PF<1.10`, `DD>20%` |
| `KB-CTB-SR-ENGULF-15M` | `56c7cfea00bcb21a` | 1025 (299) | -0.1594R | -0.3092R | 0.6186 | 0.7275 / 0.5413 | 89.65% | 303 (204) | [-0.3902, -0.1087] | 0.25 | **DISABLED** | `train_val_exp<=0`, `OOS_PF<1.10`, `DD>20%` |
| `KB-RAYNER-STAGE-REV-1H` | `b32586739c6a4f4c` | 1338 (386) | -0.2257R | -0.1502R | 0.7666 | 0.6944 / 0.6253 | 94.08% | 456 (367) | [-0.2823, -0.0739] | 0.00 | **DISABLED** | `train_val_exp<=0`, `OOS_PF<1.10`, `DD>20%` |
| `KB-RAYNER-STAGE-REV-4H` | `115fe4c9ec577902` | 860 (218) | -0.1042R | -0.4438R | 0.3687 | 0.6794 / 0.6170 | 86.77% | 418 (394) | [-0.2816, -0.0794] | 0.25 | **DISABLED** | `train_val_exp<=0`, `OOS_PF<1.10`, `DD>20%` |
| `KB-EMP-EMA-PULLBACK-1H` | `eb2d263e2c4e586d` | 1882 (669) | -0.2265R | +0.2471R | 1.4659 | 0.9099 / 0.7827 | 77.81% | 586 (437) | [-0.2596, -0.0591] | 0.25 | **DISABLED** | `train_val_exp<=0`, `Ov_PF<1.0`, `DD>20%` |
| `KB-EMP-DAY1-15M` | `717f96e28fc2fc01` | 3001 (951) | -0.2307R | -0.0972R | 0.8335 | 0.7089 / 0.5647 | 99.74% | 557 (226) | [-0.3693, -0.1840] | 0.00 | **DISABLED** | `train_val_exp<=0`, `OOS_PF<1.10`, `DD>20%` |

---

## 3. Core 6 Strategy Comparison (1h, `cost-v2-20bps`, Report Only)

All 6 core strategies remain `enabled=false, approved=false`:

| Core Strategy Key | Trades | Win Rate | Net Expectancy | Profit Factor | Max DD | Total Net R |
|---|---|---|---|---|---|---|
| `ema-trend-pullback` | 2,402 | 39.01% | -0.1584R | 0.7698 | 98.31% | -380.42R |
| `range-breakout-retest` | 1,626 | 42.31% | -0.0955R | 0.8550 | 84.28% | -155.27R |
| `support-resistance-rejection` | 2,359 | 34.97% | -0.2999R | 0.6120 | 99.93% | -707.51R |
| `market-structure-continuation` | 3,174 | 41.43% | -0.1135R | 0.8299 | 98.21% | -360.40R |
| `trend-reversal-momentum` | 803 | 43.96% | -0.0325R | 0.9484 | 38.39% | -26.06R |
| `volatility-expansion-breakout` | 2,148 | 42.18% | -0.0986R | 0.8454 | 92.43% | -211.75R |
