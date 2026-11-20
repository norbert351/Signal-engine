# EMA Trend Pullback OOS Integrity Audit (Stage 1.1)

**Date:** 2026-11-20  
**Dataset:** `full_crypto_19_dataset.json` (`81,719` candles, SHA-256 `bb96721fc06e6b51cd21da3c08ecaffd69cf6edac9b742efb1a6341b65719d45`)  
**Cost Model:** `cost-v2-20bps` (`outcome-v3`)

---

## 1. Chronological Partition Boundaries & Overlap Audit

| Population | Train (`60%`) | Validation (`20%`) | Untouched OOS (`20%`) | Crossing Event Keys | Val Trades Overlapping Into OOS |
|---|---:|---:|---:|---:|---:|
| `ema-overall` (`773`) | `463` (to `2026-10-09T14:59:59Z`) | `155` (to `2026-10-30T19:59:59Z`) | `155` (`2026-10-31T04:59:59Z`–`2026-11-18T04:59:59Z`) | `0` | `10` |
| `ema-1h` (`436`) | `261` (to `2026-10-29T06:59:59Z`) | `87` (to `2026-11-09T21:59:59Z`) | `88` (`2026-11-09T21:59:59Z`–`2026-11-18T04:59:59Z`) | `0` | `10` |
| `ema-4h` (`337`) | `202` (to `2026-08-01T11:59:59Z`) | `67` (to `2026-08-11T11:59:59Z`) | `68` (`2026-08-11T15:59:59Z`–`2026-10-19T07:59:59Z`) | `0` | `20` |

---

## 2. Partition Performance & Concentration Audit (`20 bps`)

| Population | Train PF / Avg R / DD | Val PF / Avg R / DD | OOS PF / Avg R / DD | OOS 95% Block CI | Profitable OOS Symbols |
|---|---|---|---|---|---:|
| `ema-overall` | `0.5756` / `-0.2716R` / `75.41%` | `1.1617` / `+0.0938R` / `19.63%` | `1.8347` / `+0.3674R` / `21.37%` | `[+0.0141, +0.7661]` | `16/19` |
| `ema-1h` | `0.9736` / `-0.0163R` / `36.10%` | `1.0499` / `+0.0269R` / `20.05%` | `2.2895` / `+0.5199R` / `21.37%` | `[+0.0124, +0.9760]` | `16/19` |
| `ema-4h` | `0.3915` / `-0.3935R` / `58.29%` | `0.7256` / `-0.1785R` / `27.58%` | `0.8215` / `-0.0977R` / `23.57%` | `[-0.5431, +0.3533]` | `6/17` |

**Audit Conclusion:**
1. **Zero lookahead or event-key leakage:** `0` crossing event identities, parameters were fixed prior to OOS, and `ema-1h` OOS survives `10/20/30/50 bps` (`PF 2.3929 / 2.2895 / 2.1708 / 1.9374`) across `16/19` symbols (`ARBUSDT +8.98R`, `OPUSDT +5.52R`, `LTCUSDT +5.34R`, `ETHUSDT +4.53R`, `BCHUSDT +4.28R`).
2. **However, strong period/regime dependence:** `ema-1h` OOS (`Nov 9–18`) captures a 9-day crypto downtrend window (`SHORT`-favorable), whereas `ema-1h` Train (`261` trades) had `PF 0.9736` (`DD 36.10%`), and even OOS alone has `Max DD 21.37%` (`> 20%`). Thus OOS PF `2.2895` cannot be treated as sufficient proof of a robust all-regime edge.
