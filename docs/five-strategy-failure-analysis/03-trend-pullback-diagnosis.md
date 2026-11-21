# 03 — Diagnosis: `ALPHA-TREND-PULLBACK-V1`

## Findings (`2,187` Accepted Trades, `cost-v2-20bps`)
- **Gross vs Net:** `0 bps PF = 1.0334` (`+0.0217R`), `20 bps PF = 0.8274` (`-0.1223R`), cost drag = `0.1440R/trade`.
- **Directional Asymmetry:** `SHORT` (`1,258` trades, `PF = 0.9257`, `avgGrossR = +0.0798R`) materially outperformed `LONG` (`929` trades, `PF = 0.7071`, `avgGrossR = -0.0569R`).
- **Regime Sensitivity:** `BTC_LED` (`102` trades, `PF = 1.2384`) and `RANGING` (`95` trades, `PF = 1.2048`) were positive, whereas `trending` (`1,673` trades, `PF = 0.8207`) and `highOrExtremeVol` (`445` trades, `PF = 0.7358`) lost money.
- **Root Cause:** `EMA20/EMA50` alignment on `1h`/`4h` enters late in `trending` markets (`avgGrossR = +0.0148R`) with stops too tight relative to `20 bps` costs (`0.144R/trade`).
