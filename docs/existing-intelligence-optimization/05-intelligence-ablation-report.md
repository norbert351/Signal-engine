# 05 — Intelligence Ablation Report

- **Script:** `scripts/run_existing_intelligence_ablation.mjs`
- **Artifact:** `artifacts/existing-intelligence-optimization/stage_a_ablation_and_attribution.json`
- **Protocol:** Identical 19-symbol dataset (`b1aaea03...9c3a`), `cost-v2-20bps`, `outcome-v3`, `DEFAULT_PORTFOLIO_CFG` (`1.0%` base risk, `maxConcurrentPositions=5`, `maxPerCluster=2`, `clusterRiskBudgetR=1.5`, volatility scaling).

## 1. `HTF-A2-TREND-PULLBACK-SHORT` Ablations
| Experiment | Raw | Accepted | Overall PF | OOS PF (n) | Net Expectancy (R) | Max DD (%) | WF Folds |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: | :---: |
| `A_BASELINE` (Frozen) | 4,737 | 433 | 1.1085 | 1.8777 (89) | +0.0641 | 35.50% | 3/6 |
| **`B_MARKET_STRUCTURE`** | 3,757 | 411 | **1.1927** | 1.8805 (79) | **+0.1120** | **32.03%** | **4/6** |
| `C_REGIME_V2` | 3,941 | 397 | 1.1382 | 1.8683 (80) | +0.0800 | 36.87% | 3/6 |
| `D_LIQUIDITY` (non-opposing) | 3,188 | 398 | 1.1456 | 1.9445 (80) | +0.0861 | 35.70% | **4/6** |
| `D2_LIQUIDITY_STRICT_SWEEP` | 629 | 218 | 1.1290 | 1.9012 (51) | +0.0774 | 25.96% | 3/6 |
| `E_CANDLESTICK` | 2,315 | 386 | **1.0876** | **1.6181** (78) | +0.0519 | **40.81%** | **2/6** |
| **`F_MTF_ALIGNMENT`** | 3,508 | 369 | **1.1914** | 1.7497 (81) | **+0.1067** | **32.74%** | 3/6 |
| **`G_CROSS_MARKET_BTC`** | 4,514 | 419 | **1.1586** | **2.2224** (85) | +0.0933 | 36.34% | 3/6 |
| `H_PDF_KNOWLEDGE_SL_AND_CONFLUENCE` | 1,949 | 382 | 1.1325 | 1.9733 (76) | +0.0797 | 38.45% | 3/6 |
| `I_COMBINED_REGIME_MTF_XMK` | 3,085 | 377 | 1.1135 | 2.4446 (71) | +0.0684 | 38.75% | 3/6 |

## 2. Key Conclusions
- **Predictive Value Added:** `B_MARKET_STRUCTURE` (+0.0479R, WF 4/6), `F_MTF_ALIGNMENT` (+0.0426R), `G_CROSS_MARKET_BTC` (OOS PF `2.2224`), `D_LIQUIDITY` (WF 4/6).
- **No Value / Harmful:** `E_CANDLESTICK` reduced PF (`1.0876`), OOS PF (`1.6181`), WF (`2/6`), and increased drawdown (`40.81%`). Excluded from mandatory filtering.
