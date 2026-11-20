# Market Intelligence Signal Ablation Study (Stage 6)

**Date:** 2026-11-20  
**Frozen Dataset:** `full_crypto_19_dataset.json` (`81,719` candles, `10 bps` base cost, `15m` LTF intrabar resolution, `AMBIGUOUS_INTRABAR` excluded)

| Group | Detected | Completed (Amb) | Win Rate | Avg Net R | PF | 95% CI (Net R) | Incremental Value |
|---|---|---|---|---|---|---|---|
| `A_baseline` | `19,128` | `19,107` (`21`) | `38.03%` | `+0.0109R` | `1.0175` | `[-0.0090, +0.0308]` | Baseline |
| `B_regime_context` | `9,123` | `9,114` (`9`) | `38.93%` | `+0.0345R` | `1.0560` | `[+0.0056, +0.0653]` | **Positive** |
| `C_mtf_aligned` | `10,720` | `10,710` (`10`) | `38.38%` | `+0.0037R` | `1.0059` | `[-0.0251, +0.0292]` | **Degrades** |
| `D_structural_confirmed` | `9,651` | `9,645` (`6`) | `39.76%` | `+0.0591R` | `1.0973` | `[+0.0311, +0.0884]` | **Positive** |
| `E_volatility_suitable` | `12,731` | `12,718` (`13`) | `38.25%` | `+0.0016R` | `1.0026` | `[-0.0221, +0.0247]` | **Neutral/Negative** |
| `F_cross_market_aligned` | `16,189` | `16,169` (`20`) | `39.69%` | `+0.0623R` | `1.1021` | `[+0.0400, +0.0843]` | **Positive** |
| `H_combined_deterministic` | `3,525` | `3,525` (`0`) | `42.58%` | `+0.0945R` | `1.1646` | `[+0.0472, +0.1450]` | **Highest PF, high DD (`99.73%` uncapped)** |

## Conclusion
- Naive MTF alignment (`C_mtf_aligned`) and naive volatility contraction exclusion (`E_volatility_suitable`) do **not** improve net expectancy.
- Regime context (`B`), structural trend confirmation (`D`), and BTC cross-market alignment (`F`) each produce statistically positive 95% CIs above `A_baseline`.
