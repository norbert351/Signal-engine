# Controlled Range Breakout Retest Research Report (Stage 10)

**Date:** 2026-11-20  
**Strategy:** `range-breakout-retest` (`v1`, `89` completed canonical signals, `18` OOS signals)  
**Cost Model:** `cost-v2-20bps` (`outcome-v3`)

---

## 1. Preregistered Independent Hypothesis Tests (`20 bps`)

| Hypothesis | Description | Retained | Retention % | PF | Avg Net R | Max DD | OOS Trades | OOS PF |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| `H-RBR-BASE` | Unfiltered baseline | `89` | `100.00%` | `1.0089` | `+0.0061R` | `26.29%` | `18` | `3.0604` |
| `H-RBR-A` | Breakout `relativeVolume >= 1.2` | `82` | `92.13%` | `0.9584` | `-0.0290R` | `22.98%` | `17` | `2.7392` |
| `H-RBR-B` | `ADX >= 20` on entry TF | `0` | `0.00%` | `—` | `—` | `—` | `0` | `—` |
| `H-RBR-C` | `4h` timeframe only | `33` | `37.08%` | `1.4394` | `+0.2704R` | `8.16%` | `7` | `1.1090` |

---

## 2. Qualification Status

- `range-breakout-retest` remains **`INSUFFICIENT_SAMPLE`** (`89 < 100` minimum total trades; `18 < 30` minimum OOS trades).
- Consistent with Stage 10 rules, the `100`-trade minimum is preserved and not lowered. Forward shadow observation should continue until `>= 100` total and `>= 30` OOS outcomes accumulate.
