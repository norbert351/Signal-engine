# Canonical-Event Strategy Validation Report (Stages 11–12)

**Date:** 2026-11-20  
**Frozen Dataset:** `full_crypto_19_dataset.json` (`81,719` candles, `SHA-256 bb96721fc06e6b51cd21da3c08ecaffd69cf6edac9b742efb1a6341b65719d45`)  
**Qualification Gates:** `>= 100` total trades, `>= 30` OOS trades, `Overall PF >= 1.0`, `OOS PF >= 1.15`, `Max DD <= 20%`, positive cost-adjusted OOS expectancy.

---

## 1. Six-Strategy Re-Evaluation Under Canonical Event & Signal Integrity

| Strategy | Trades | Overall PF (10/20/30 bps) | Avg Net R (10 bps) | Gross / Net / Comp Return | Max DD | OOS Trades | OOS PF (10 bps) | Bootstrap 95% CI (Net R) | Gate Outcome |
|---|---:|---|---:|---|---:|---:|---:|---|---|
| `market-structure-continuation` | `675` | `1.0078` / `0.9903` / `0.9731` | `+0.0044R` | `-234.75%` / `-369.75%` / `-3.02%` | `57.66%` | `156` | `1.3611` | `[-0.1049, +0.1043]` | **FAIL** (Max DD `> 20%`) |
| `ema-trend-pullback` | `790` | `1.1585` / `1.1390` / `1.1199` | `+0.0882R` | `-161.44%` / `-319.44%` / `+85.09%` | `55.20%` | `170` | `1.9885` | `[-0.0175, +0.1773]` | **FAIL** (Max DD `> 20%`) |
| `range-breakout-retest` | `92` | `1.3153` / `1.2971` / `1.2793` | `+0.2081R` | `+10.32%` / `-8.08%` / `+19.41%` | `22.40%` | — | — | `[-0.1594, +0.5549]` | **FAIL** (`< 100` trades, DD `> 20%`) |
| `support-resistance-rejection` | `712` | `0.8584` / `0.8458` / `0.8335` | `-0.0998R` | `-467.13%` / `-609.53%` / `-54.57%` | `67.28%` | `152` | `0.8390` | `[-0.2025, +0.0181]` | **FAIL** (PF `< 1.0`, DD `> 20%`) |
| `trend-reversal-momentum` | `538` | `0.9934` / `0.9769` / `0.9607` | `-0.0039R` | `-171.99%` / `-279.59%` / `-7.12%` | `63.13%` | `154` | `0.4763` | `[-0.1147, +0.1150]` | **FAIL** (PF `< 1.0`, DD `> 20%`) |
| `volatility-expansion-breakout` | `30` | `1.6203` / `1.5949` / `1.5701` | `+0.3225R` | `+15.42%` / `+9.42%` / `+9.73%` | `9.88%` | `13` | `0.4742` | `[-0.3131, +0.9645]` | **FAIL** (`< 100` trades, `< 30` OOS) |

---

## 2. `market-structure-continuation` Variants A–G Comparison (10 bps)

| Variant | Description | Trades | PF | Avg Net R | Max DD | OOS PF |
|---|---|---:|---:|---:|---:|---:|
| **A** | Original repeated-entry baseline (preserved) | `5,825` | `1.2751` | `+0.1546R` | `99.89%` | `2.3833` |
| **B** | Canonical BOS event, 1 signal per event | `675` | `1.0078` | `+0.0044R` | `57.66%` | `1.3611` |
| **C** | 1 signal per event + explicit re-entry on new BOS | `675` | `1.0078` | `+0.0044R` | `57.66%` | `1.3611` |
| **D** | 1 signal per event + structure invalidation | `607` | `0.9915` | `-0.0048R` | `60.91%` | `1.4466` |
| **E** | Event-based + MTF confirmation (`higherTimeframeBias`) | `459` | `0.8697` | `-0.0754R` | `67.16%` | `1.6769` |
| **F** | Event-based + trending regime context | `0` | `0.0000` | `0.0000R` | `0.00%` | `0.0000` |
| **G** | Event-based + BTC cross-market diagnostic alignment | `362` | `1.0116` | `+0.0065R` | `52.91%` | `1.8916` |

## 3. Qualification Decision
**`0/6` strategies qualify.** Every strategy remains `enabled=false` and `approved=false`. The canonical event architecture successfully eliminated the `5,825`-trade duplicate-BOS inflation artifact (`9,481,161` duplicate event detections prevented across `209,282` unique events).
