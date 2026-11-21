# Combined EMA 1h SHORT + LOW Volatility Hypothesis Report (Stage 7)

**Date:** 2026-11-20  
**Hypothesis ID:** `HYP-EMA-1H-SHORT-LOWVOL`  
**Dataset:** `extended_crypto_19_dataset_v2.json` (`304,304` candles, `365` days, `20 bps`)

---

## 1. Ablation Comparison (`365` Days, `20 bps`)

| Variant | Raw Trades | `N_eff` | PF (`20 bps`) | Avg Net R | Max DD | OOS PF | `WF90` Pos % | Profitable Symbols | Status |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---|
| `A: EMA-1H-BASE` | `2,654` | `1,281` | `0.9122` | `-0.0532R` | `92.33%` | `1.2261` | `14.29%` | `4/19` | `FAILED` |
| `B: EMA-1H-SHORT` | `1,605` | `771` | `1.0913` | `+0.0508R` | `71.94%` | `1.6221` | `28.57%` | `13/19` | `RESEARCH_CANDIDATE` |
| `C: EMA-1H-LOWVOL` | `903` | `542` | `0.9531` | `-0.0293R` | `60.97%` | `1.5360` | `28.57%` | `6/19` | `FAILED` |
| `D: HYP-EMA-1H-SHORT-LOWVOL` | `526` | `308` | `1.1539` | `+0.0876R` | `47.68%` | `2.3561` | `28.57%` | `11/19` | `RESEARCH_CANDIDATE` |
| `E: HYP-EMA-1H-SHORT-LOWVOL-STRUCT` | `123` | `103` | `0.9888` | `-0.0072R` | `16.64%` | `1.1355` | `42.86%` | `7/18` | `INSUFFICIENT_SAMPLE` |

**Conclusion:** Combining `SHORT + LOWVOL` (`D`) raises PF (`1.1539` @ `20 bps`, `1.2111` @ `10 bps`, `1.0893` @ `30 bps`, `0.9631` @ `50 bps`) relative to `B` and `C`, **but fails both `Max DD <= 20%` (`47.68%`) and `WF90 >= 50%` (`28.57%`)**, with `clusterCi95 [-0.1265, +0.1738]` spanning zero.
