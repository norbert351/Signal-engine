# 04 — Diagnosis: `ALPHA-LIQUIDITY-SWEEP-V1`

## Findings (`499` Accepted Trades, `cost-v2-20bps`)
- **Gross vs Net:** `0 bps PF = 0.8508` (`-0.0971R`), `20 bps PF = 0.6743` (`-0.2443R`), cost drag = `0.1472R/trade`.
- **Directional Asymmetry:** `SHORT` (`234` trades, `PF = 0.7543`, `avgGrossR = -0.0321R` in dev) vs `LONG` (`265` trades, `PF = 0.6073`, `avgGrossR = -0.2250R` in dev).
- **Root Cause:** Single-candle wick rejections of `analyzeLiquidity` levels frequently represent momentum continuation rather than true reversals. Without structural break-of-structure confirmation, fading `1h` sweeps has negative expectancy even before transaction costs.
