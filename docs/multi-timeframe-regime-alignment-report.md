# Multi-Timeframe Regime Alignment Report (Stage 7)

**Date:** 2026-11-20  
**Causal Constraint:** All higher-timeframe (`4h`, `1d`) regime snapshots are computed strictly from closed candles with `closeTime <= evaluationTimestamp`.  
**Cost Model:** `cost-v2-20bps` (`outcome-v3`)

---

## 1. Independent Causal MTF Filter Comparison (`ema-trend-pullback`)

| Experiment | Description | Trades | Win Rate | PF (`20 bps`) | Avg Net R | Comp Return | Max DD | 95% Block CI |
|---|---|---:|---:|---:|---:|---:|---:|---|
| `A_no_mtf_filter` | `1h` baseline (no HTF regime-v2 filter) | `436` | `42.20%` | `1.1805` | `+0.1006R` | `+48.71%` | `36.10%` | `[-0.0694, +0.2956]` |
| `B_1h_aligned_4h` | `1h` aligned with causal `4h` trend | `320` | `40.00%` | `1.0999` | `+0.0582R` | `+16.80%` | `33.48%` | `[-0.1782, +0.2996]` |
| `C_1h_aligned_1d` | `1h` aligned with causal `1d` trend | `253` | `41.50%` | `1.1296` | `+0.0704R` | `+16.81%` | `39.01%` | `[-0.1675, +0.3237]` |
| `D_4h_aligned_1d` | `4h` aligned with causal `1d` trend | `282` | `30.85%` | `0.4926` | `-0.3335R` | `-61.62%` | `61.62%` | `[-0.5031, -0.1354]` |
| `E_full_causal_mtf` | `1h` aligned with both `4h` & `1d` | `191` | `41.36%` | `1.1685` | `+0.0941R` | `+17.49%` | `32.08%` | `[-0.2100, +0.4218]` |

**Conclusion:** Causal MTF alignment filters (`B`, `C`, `E`) reduce sample size by `27%–56%` without improving PF (`1.0999–1.1685` vs `1.1805`) or bringing Max DD below `20%` (`32.08%–39.01%`).
