# 06 — Diagnosis: `ALPHA-SR-REJECTION-V1`

## Findings (`2,292` Accepted Trades, `cost-v2-20bps`)
- **Gross vs Net:** `0 bps PF = 1.0221` (`+0.0147R`), `20 bps PF = 0.7395` (`-0.2055R`), cost drag = **`0.2202R/trade`** (highest of all 5 strategies).
- **Directional Asymmetry:** `SHORT` (`1,237` trades, `PF = 0.8212`, `avgGrossR = +0.0850R` in dev) vs `LONG` (`1,055` trades, `PF = 0.6507`, `avgGrossR = -0.0783R` in dev).
- **Root Cause:** `9.19h` average holding time and tight rejection-candle stops amplify `20 bps` round-trip costs to `0.2202R` per trade (`107.16%` of net loss), while horizontal S/R touches without strong trend alignment yield only `+0.0147R` gross.
