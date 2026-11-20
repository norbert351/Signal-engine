# Market Intelligence Ablation Study (Stage 9)

**Date:** 2026-11-20  
**Job:** `full-signal-val-v1` | **Dataset:** `full_crypto_19_dataset.json` (`19` crypto perpetuals, `3,370` baseline trades)

| Variant | Trades | Win Rate | PF | Net Exp | Max DD | Avg R | Avg MAE% | Avg MFE% |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| **A: Baseline (No Additional Intel Filter)** | 3,370 | 38.10% | 1.0209 | +0.000125 | 95.83% | +0.0125 | 2.6435% | 3.1822% |
| **B: Regime Context (`regimeOk`)** | 1,676 | 41.53% | 1.1687 | +0.000950 | 78.55% | +0.0950 | 2.5960% | 3.4170% |
| **C: MTF Aligned (`1d`+`4h` agreement)** | 1,915 | 38.28% | 0.9771 | -0.000136 | 96.61% | -0.0136 | 2.6066% | 3.1624% |
| **D: Structural Confirmed (`BOS`/swing trend)** | 1,785 | 40.17% | 1.1130 | +0.000665 | 78.86% | +0.0665 | 2.5967% | 3.3550% |
| **E: Volatility Suitable (No Contraction)** | 2,405 | 38.25% | 1.0022 | +0.000013 | 94.08% | +0.0013 | 2.6947% | 3.2449% |
| **F: Cross-Market Non-Conflicting (`BTC` `4h`)** | 2,748 | 40.36% | 1.1389 | +0.000811 | 94.56% | +0.0811 | 2.5791% | 3.3339% |
| **G/H: Combined Intelligence (No AI)** | 707 | 44.55% | 1.2444 | +0.001317 | 76.99% | +0.1317 | 2.5923% | 3.6140% |
| **I: Combined Intelligence + AI Explanations** | 707 | 44.55% | 1.2444 | +0.001317 | 76.99% | +0.1317 | 2.5923% | 3.6140% |

**Key Conclusion:** Local `regimeOk` (`B`, `PF 1.1687`) and `BTC` cross-market alignment (`F`, `PF 1.1389`) improved expectancy, whereas lagging `1d` MTF alignment (`C`, `PF 0.9771`) degraded it. Even `G/H` (`PF 1.2444`) still suffers `76.99%` unthrottled portfolio drawdown and fails the `20%` DD gate. Variant `I` is identical to `G/H` because AI never alters deterministic trade decisions.
