# 05 — Diagnosis: `ALPHA-BREAKOUT-RETEST-V1`

## Findings (`1,924` Accepted Trades, `cost-v2-20bps`)
- **Gross vs Net:** `0 bps PF = 1.0166` (`+0.0112R`), `20 bps PF = 0.7708` (`-0.1756R`), cost drag = `0.1868R/trade`.
- **Directional & Volatility:** `SHORT` (`1,019` trades, `PF = 0.8032`) vs `LONG` (`905` trades, `PF = 0.7359`). `nonHighVolOnly` (`PF = 0.6972`) performed worse than `baseline` (`0.7360` in dev), indicating low-vol breakouts suffer high false-breakout rates.
- **Root Cause:** Tight retest stops (`meanHoldingHours = 11.43h`) generate `0.1868R/trade` cost drag while breakout-retest entries lack sufficient directional follow-through (`+0.0112R` gross).
