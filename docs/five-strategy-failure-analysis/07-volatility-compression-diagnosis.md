# 07 — Diagnosis: `ALPHA-VOL-COMPRESSION-V1`

## Findings (`635` Accepted Trades, `cost-v2-20bps`)
- **Gross vs Net:** `0 bps PF = 0.9318` (`-0.0442R`), `20 bps PF = 0.7168` (`-0.2160R`), cost drag = `0.1718R/trade`.
- **Directional & Volatility:** Unlike the other four families, `LONG` (`270` trades, `PF = 0.7601`, `avgGrossR = +0.0599R` in dev) outperformed `SHORT` (`365` trades, `PF = 0.6857`, `avgGrossR = -0.2007R` in dev). Entries in `HIGH`/`EXTREME` volatility (`43` trades) collapsed to `PF = 0.3295`.
- **Root Cause:** Entering on the `1h` expansion bar itself means much of the initial displacement is already priced into the entry, leaving negative gross expectancy (`-0.0442R`) before `0.1718R` cost drag.
