# 03 — Historical Backtesting, Cost Sensitivity, and Portfolio Risk Analysis

All 5 strategies were evaluated independently with `outcome-v3`, `baseRiskPerTradePct = 1.0%`, `maxConcurrentPositions = 5`, `onePerSymbol = true`, `maxPerCluster = 2`, `clusterRiskBudgetR = 1.5`, and `2`-loss `12h` symbol cooldown.

---

## 1. Primary Portfolio Performance (`cost-v2-20bps`)

| Strategy ID | Raw Signals | Accepted Trades | Overall PF | Overall Avg Net R | OOS Trades | OOS PF | OOS Avg Net R |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `ALPHA-TREND-PULLBACK-V1` | 23,930 | 2,187 | 0.8274 | -0.1223 | 566 | 0.8498 | -0.1049 |
| `ALPHA-LIQUIDITY-SWEEP-V1` | 550 | 499 | 0.6743 | -0.2443 | 128 | 0.8387 | -0.1109 |
| `ALPHA-BREAKOUT-RETEST-V1` | 4,489 | 1,924 | 0.7708 | -0.1756 | 513 | 0.8732 | -0.0923 |
| `ALPHA-SR-REJECTION-V1` | 4,913 | 2,292 | 0.7395 | -0.2055 | 619 | 0.7672 | -0.1817 |
| `ALPHA-VOL-COMPRESSION-V1` | 837 | 635 | 0.7168 | -0.2160 | 170 | 0.9191 | -0.0565 |

---

## 2. Transaction Cost Sensitivity (Overall PF / OOS PF)

| Strategy ID | `10 bps` | `20 bps` | `30 bps` | `50 bps` | `cost-v2-tiered` |
| :--- | :---: | :---: | :---: | :---: | :---: |
| `ALPHA-TREND-PULLBACK-V1` | 0.9213 / 0.9301 | 0.8274 / 0.8498 | 0.7417 / 0.7707 | 0.5995 / 0.6314 | 0.7984 / 0.8230 |
| `ALPHA-LIQUIDITY-SWEEP-V1` | 0.7561 / 0.9268 | 0.6743 / 0.8387 | 0.6027 / 0.7592 | 0.4839 / 0.6241 | 0.6512 / 0.8144 |
| `ALPHA-BREAKOUT-RETEST-V1` | 0.8829 / 0.9852 | 0.7708 / 0.8732 | 0.6751 / 0.7761 | 0.5266 / 0.6253 | 0.7389 / 0.8403 |
| `ALPHA-SR-REJECTION-V1` | 0.8653 / 0.8876 | 0.7395 / 0.7672 | 0.6354 / 0.6657 | 0.4719 / 0.5074 | 0.7053 / 0.7348 |
| `ALPHA-VOL-COMPRESSION-V1` | 0.8146 / 1.0315 | 0.7168 / 0.9191 | 0.6320 / 0.8203 | 0.4939 / 0.6575 | 0.6893 / 0.8842 |

Even at optimistic `10 bps`, all 5 un-optimized strategies show `Overall PF < 1.0`.

---

## 3. Directional (`LONG` vs `SHORT`) & Regime Highlights (`cost-v2-20bps`)

- **LONG vs SHORT PF:**
  - `ALPHA-TREND-PULLBACK-V1`: `LONG` `0.7071` (`929` trades) vs `SHORT` `0.9257` (`1,258` trades)
  - `ALPHA-LIQUIDITY-SWEEP-V1`: `LONG` `0.6073` (`265` trades) vs `SHORT` `0.7543` (`234` trades)
  - `ALPHA-BREAKOUT-RETEST-V1`: `LONG` `0.7359` (`905` trades) vs `SHORT` `0.8032` (`1,019` trades)
  - `ALPHA-SR-REJECTION-V1`: `LONG` `0.6507` (`1,055` trades) vs `SHORT` `0.8212` (`1,237` trades)
  - `ALPHA-VOL-COMPRESSION-V1`: `LONG` `0.7601` (`270` trades) vs `SHORT` `0.6857` (`365` trades)
- **Regime Pockets:** Isolated sub-regimes (e.g., `ALPHA-TREND-PULLBACK-V1` in `RANGING` `PF = 1.2048` on `95` trades; `ALPHA-VOL-COMPRESSION-V1` in `STRONG_DOWNTREND` `PF = 1.0104` on `90` trades) were observed, but per pre-registration rules, post-hoc regime cherry-picking is not used for qualification.
