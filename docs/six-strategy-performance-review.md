# Six-Strategy Performance Review (Stage 5)

**Date:** 2026-11-20  
**Dataset:** `full_crypto_19_dataset.json` (`81,719` candles, `19` crypto symbols, `1h` + `4h` with `15m` LTF intrabar resolution, `SHA-256 bb96721fc06e6b51cd21da3c08ecaffd69cf6edac9b742efb1a6341b65719d45`)

| Strategy | Status | Completed (Amb) | PF (10 bps) | PF (20 bps) | PF (30 bps) | OOS PF | LONG PF | SHORT PF | 95% CI (Net R) |
|---|---|---|---|---|---|---|---|---|---|
| `market-structure-continuation` | `RESEARCH_CANDIDATE` | `5,825` (`0`) | `1.2751` | `1.1750` | `1.0843` | `2.3833` | `0.4327` (`1,385t`) | `1.6819` (`4,440t`) | `[+0.1182, +0.1913]` |
| `ema-trend-pullback` | `RESEARCH_CANDIDATE` | `4,787` (`6`) | `1.0506` | `0.9639` | `0.8857` | `1.8752` | `0.5032` (`1,223t`) | `1.2968` (`3,564t`) | `[-0.0061, +0.0716]` |
| `range-breakout-retest` | `FAILED` | `374` (`0`) | `0.9932` | `0.8992` | `0.8163` | `1.3145` | `1.0652` (`106t`) | `0.9653` (`268t`) | `[-0.1564, +0.1443]` |
| `support-resistance-rejection` | `FAILED` | `4,488` (`15`) | `0.9579` | `0.8596` | `0.7732` | `1.2163` | `0.8313` (`1,773t`) | `1.0463` (`2,715t`) | `[-0.0734, +0.0144]` |
| `trend-reversal-momentum` | `FAILED` | `3,590` (`0`) | `0.6955` | `0.6408` | `0.5911` | `0.3811` | `0.4417` (`2,510t`) | `1.5928` (`1,080t`) | `[-0.2378, -0.1562]` |
| `volatility-expansion-breakout` | `INSUFFICIENT_SAMPLE` | `43` (`0`) | `1.4344` | `1.3499` | `1.2718` | `0.3462` | `14.5840` (`15t`) | `0.1627` (`28t`) | `[-0.1748, +0.6963]` |

## Key Findings
- **All 6 strategies fail mandatory promotion gates** (`0/6` `QUALIFIED_FOR_REVIEW`).
- `market-structure-continuation` is the strongest candidate (`14/19` symbols positive, survives `30 bps` stress cost, positive 95% CI), but fails `maxDrawdown <= 20%` (`99.89%` uncapped / `37.16%` capped at 3 concurrent positions) and exhibits strong `SHORT` vs `LONG` regime asymmetry.
- `ema-trend-pullback` loses profitability at `20 bps` (`PF 0.9639`) and its 95% CI includes `0`.
