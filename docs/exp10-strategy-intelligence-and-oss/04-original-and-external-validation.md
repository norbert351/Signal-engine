# 04. Original & External Strategy Archive-Only Validation Results

Evaluated on `snap-46d5ca6a3d242516` (`20bps` & `30bps` + funding, next-bar-open fills, `research/strategy_intelligence_catalogue/catalogue_validation_results.json`):

| Strategy ID | Origin | TF | Trades (OOS) | Net Exp (20bps) | OOS Exp | OOS PF | Max DD | EXP-10 Overlap | Gate Status |
|---|---|---|---:|---:|---:|---:|---:|---:|---|
| `ORIG-SWING-1D-TSMOM-VOL-TARGET-V1` | Original | `1d` | `136` (`29`) | `-0.0222R` | `-0.1361R` | `0.8194` | `13.77%` | `7.35%` | `INSUFFICIENT_EVIDENCE` |
| `ORIG-INTRA-4H-COMPRESSION-BREAK-V1` | Original | `4h` | `366` (`84`) | `-0.1546R` | `-0.5027R` | `0.4787` | `49.89%` | `2.19%` | `RETIRED_FROM_ACTIVE_RESEARCH` |
| `OSS-SWING-4H-BB-KC-SQUEEZE-V1` | External (MIT) | `4h` | `429` (`91`) | `-0.0382R` | `-0.0000R` | `1.0000` | `33.89%` | `1.63%` | `RETIRED_FROM_ACTIVE_RESEARCH` |
| `OSS-SWING-4H-SUPERTREND-ATR-V1` | External (MIT-Ed) | `4h` | `543` (`108`) | `-0.0275R` | `-0.1203R` | `0.8270` | `28.27%` | `0.37%` | `RETIRED_FROM_ACTIVE_RESEARCH` |
| `OSS-SWING-1D-ICHIMOKU-CLOUD-V1` | External (MIT) | `1d` | `103` (`24`) | `+0.1863R` | `+0.5098R` | `1.8237` | `10.90%` | `6.80%` | `INSUFFICIENT_EVIDENCE` |

## Key Findings

- **No qualification thresholds were lowered**: `3` strategies failed cost-adjusted expectancy/drawdown gates and were honestly retired; `OSS-SWING-1D-ICHIMOKU-CLOUD-V1` showed strong OOS expectancy (`+0.5098R`, `PF 1.8237`, `DD 10.90%`) and low overlap with EXP-10 (`6.80%`), but fell `6` trades short of the `30`-trade OOS minimum (`24` OOS trades).
