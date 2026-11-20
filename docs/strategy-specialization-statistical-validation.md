# Strategy Specialization Statistical Validation (Stage 9)

**Date:** 2026-11-20  
**Frozen Dataset:** `full_crypto_19_dataset.json` (`81,719` candles, SHA-256 `bb96721fc06e6b51cd21da3c08ecaffd69cf6edac9b742efb1a6341b65719d45`)  
**Bootstrap:** Dependence-aware Block Bootstrap (`blockSize = 5`, `500` resamples, `95%` CI)

---

## 1. Specialization Variants Across Cost Models (`10 / 20 / 30 / 50 bps`)

| Variant | Trades (`OOS`) | PF (`10 / 20 / 30 / 50 bps`) | OOS PF (`20 bps`) | Max DD (`20 bps`) | 95% Block CI (`20 bps`) | Gate Outcome (`20 bps`) |
|---|---:|---|---:|---:|---|---|
| `VAR-EMA-1H-BASE` | `436` (`88`) | `1.2438 / 1.1805 / 1.1150 / 0.9914` | `2.2895` | `36.10%` | `[-0.0694, +0.2956]` | **FAILED** (`Max DD > 20%`) |
| `VAR-EMA-1H-1SYM` | `433` (`88`) | `1.2444 / 1.1812 / 1.1157 / 0.9921` | `2.2895` | `35.41%` | `[-0.0796, +0.2944]` | **FAILED** (`Max DD > 20%`) |
| `VAR-EMA-1H-STABLE-REGIME` | `144` (`29`) | `1.1108 / 1.0534 / 0.9945 / 0.8831` | `1.3268` | `19.93%` | `[-0.2446, +0.3365]` | **INSUFFICIENT_SAMPLE** (`OOS 29 < 30`) |
| `VAR-EMA-1H-MTF-4H-ALIGNED` | `320` (`64`) | `1.1567 / 1.0999 / 1.0395 / 0.9239` | `1.7141` | `33.48%` | `[-0.1782, +0.2996]` | **FAILED** (`Max DD > 20%`) |
| `VAR-EMA-1H-SHORT-ONLY` | `315` (`63`) | `1.6633 / 1.5928 / 1.5102 / 1.3458` | `1.6792` | `21.37%` | `[+0.0368, +0.5383]` | **FAILED** (`Max DD 21.37% > 20%`) |
| `VAR-RBR-BASE` | `89` (`18`) | `1.0635 / 1.0089 / 0.9560 / 0.8591` | `3.0604` | `26.29%` | `[-0.3868, +0.6210]` | **INSUFFICIENT_SAMPLE** (`89 < 100`, `18 < 30`) |

**Qualification Result:** `0` variants pass all promotion gates (`0` `QUALIFIED_FOR_REVIEW`, `0` `APPROVED`).
