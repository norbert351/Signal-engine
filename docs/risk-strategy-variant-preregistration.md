# Risk & Strategy Variant Preregistration (Stage 11)

**Date:** 2026-11-20  
**Frozen Dataset:** `full_crypto_19_dataset.json` (`81,719` candles, SHA-256 `bb96721fc06e6b51cd21da3c08ecaffd69cf6edac9b742efb1a6341b65719d45`)  
**Policy:** All original 6 strategies preserved untouched (`enabled=false`, `approved=false`). No combined-filter variant is promoted without first validating individual effects.

---

## 1. Preregistered Research Variants

| Experiment ID | Strategy | Hypothesis | Cost Model | Outcome |
|---|---|---|---|---|
| `EXP-EMA-1H-20BPS` | `ema-trend-pullback` (`1h` only) | Restricting `ema-trend-pullback` to `1h` eliminates `4h` structural lag (`PF 0.5361`) | `cost-v2-20bps` | `PF 1.1805`, `OOS PF 2.2895`, **FAIL** (`Max DD 36.10% > 20%`) |
| `EXP-EMA-1.5R-20BPS` | `ema-trend-pullback` (`1.5R` single target) | Aligning TP (`1.5R`) with `avgMfeR` (`1.24R`) improves realization | `cost-v2-20bps` | `PF 0.9393`, `Max DD 57.10%`, **FAIL** (`Overall PF < 1.0`, `DD > 20%`) |
| `EXP-EMA-1SYM-20BPS` | `ema-trend-pullback` (`onePerSymbol`) | Preventing same-symbol overlap reduces correlated losses | `cost-v2-20bps` | `PF 1.0004`, `Max DD 56.52%`, **FAIL** (`DD > 20%`) |
| `EXP-RBR-4H-20BPS` | `range-breakout-retest` (`4h` only) | `4h` breakouts avoid `1h` noise | `cost-v2-20bps` | `33` trades, `PF 1.4394`, `DD 8.16%`, **INSUFFICIENT_SAMPLE** |

None of the preregistered variants pass all promotion gates. No production or strategy code was modified to force profitability.
