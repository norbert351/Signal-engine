# Stop-Loss & Take-Profit Research Report (Stage 5)

**Date:** 2026-11-20  
**Subject:** `ema-trend-pullback` (`773` canonical signals, `155` OOS signals)  
**Cost Model:** `cost-v2-20bps` (`REALISTIC_OPEN` gap policy, `AMBIGUOUS` intrabar policy)  
**Note:** Entry logic preserved identically across all experiments; original strategy implementations remain untouched.

---

## 1. Exit Model Experiments (`ema-trend-pullback`, `20 bps`)

| Experiment | Description | Trades | PF | Avg Net R | Max DD | OOS PF | OOS Avg Net R |
|---|---|---:|---:|---:|---:|---:|---:|
| `A_baseline` | Existing (`min(swing, 1.5 ATR)` stop, `2R/3R` 50/50) | `773` | `0.8806` | `-0.0702R` | `75.41%` | `1.8347` | `+0.3674R` |
| `B_structural_only` | Structural swing stop (min `0.5 ATR`), `2R/3R` | `773` | `0.8904` | `-0.0685R` | `71.59%` | `1.7180` | `+0.3468R` |
| `C_atr_2_0` | Pure `2.0 ATR` stop, `2R/3R` | `773` | `0.9001` | `-0.0602R` | `76.98%` | `1.7408` | `+0.3559R` |
| `D_fixed_2R_single` | Baseline stop, `100%` at `2.0R` (no TP2) | `773` | `0.8741` | `-0.0740R` | `71.24%` | `1.7681` | `+0.3381R` |
| `E_fixed_1_5R_single` | Baseline stop, `100%` at `1.5R` | `773` | `0.9393` | `-0.0332R` | `57.10%` | `1.6834` | `+0.2810R` |
| `F_partial_1_5R_3R_be` | Baseline stop, `50%` at `1.5R` + BE stop + `50%` at `3.0R` | `773` | `0.9165` | `-0.0457R` | `66.19%` | `1.7483` | `+0.3077R` |
| `G_time_exit_24h_72h` | Baseline stop/targets, `24h` (`1h`) / `72h` (`4h`) expiry | `773` | `0.8532` | `-0.0766R` | `61.91%` | `1.2445` | `+0.0960R` |

---

## 2. Conclusions

1. **Take-Profit Realism (`1.5R` vs `2R/3R`):** Consistent with Stage 4 (`avgMfeR = 1.24R`), lowering the target to `1.5R` single (`E_fixed_1_5R_single`) or `1.5R/3.0R + BE` (`F_partial_1_5R_3R_be`) improves PF (`0.8806 -> 0.9393` and `0.9165`) and reduces Max DD (`75.41% -> 57.10%` and `66.19%`).
2. **Exit Changes Alone Do Not Recover Overall Profitability:** None of Experiments `A`–`G` achieve `Overall PF >= 1.0` or `Max DD <= 20%` on the unfiltered `773`-trade sample at `20 bps`.
