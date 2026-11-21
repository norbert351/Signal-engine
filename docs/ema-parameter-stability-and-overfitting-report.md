# EMA Parameter Stability & Overfitting Report (Stage 8)

**Date:** 2026-11-20  
**Script:** [run_ema_param_stability.mjs](file:///home/deploy/Signal-engine/scripts/run_ema_param_stability.mjs)  
**Dataset:** `extended_crypto_19_dataset_v2.json` (`304,304` candles, `365` days `1h`, `20 bps`)

---

## 1. Preregistered Neighborhood Sensitivity (`ema-trend-pullback` `1h`, `20 bps`)

| Configuration | All Trades | All PF | All Max DD | SHORT Trades | SHORT PF | SHORT Max DD |
|---|---:|---:|---:|---:|---:|---:|
| `ema_15_40_stop_1.5` | `2,942` | `0.8713` | `96.23%` | `1,755` | `1.0149` | `77.68%` |
| `ema_20_50_stop_1.25` | `2,655` | `0.8991` | `93.52%` | `1,611` | `1.0662` | `71.87%` |
| `ema_20_50_stop_1.5_BASE` | `2,656` | `0.9117` | `92.41%` | `1,607` | `1.0887` | `71.94%` |
| `ema_20_50_stop_1.75` | `2,644` | `0.9103` | `93.02%` | `1,600` | `1.0948` | `74.14%` |
| `ema_25_60_stop_1.5` | `2,472` | `0.9185` | `90.81%` | `1,506` | `1.0552` | `74.20%` |

**Conclusion:** Performance varies smoothly across the parameter neighborhood (no isolated parameter peak), and **all 5 neighbors** fail promotion gates (`All PF < 1.0`, `Max DD 71.87%–96.23%`), confirming that `ema-trend-pullback` `1h` lacks a robust all-cycle edge over 365 days.
