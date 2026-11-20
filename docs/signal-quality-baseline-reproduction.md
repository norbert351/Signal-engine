# Signal Quality Baseline Reproduction (Stage 1)

**Date:** 2026-11-20  
**Frozen Dataset:** `full_crypto_19_dataset.json` (`81,719` candles, `19` crypto symbols, `1h` + `4h` with `15m` LTF intrabar resolution, `SHA-256 bb96721fc06e6b51cd21da3c08ecaffd69cf6edac9b742efb1a6341b65719d45`)

## Reproduced Baseline (`market-structure-continuation` v1, `10 bps` cost)
- **Completed Trades:** `5,825` (`0` ambiguous)
- **Profit Factor:** `1.2751` (`10 bps`), `1.1750` (`20 bps`), `1.0843` (`30 bps`)
- **OOS Profit Factor:** `2.3833` (`1,982` OOS trades)
- **Bootstrap 95% CI (Net R):** `[+0.1182R, +0.1913R]`
- **Positive Symbols:** `14/19`
- **Walk-Forward:** `2/4` folds positive
- **Uncapped Max Drawdown:** `99.89%` (`maxConcurrency = 275`, `avgConcurrency = 92.2`)
- **3-Position Concurrency Cap:** `260` trades, `PF 0.8843`, `DD 37.16%`, `compReturn -18.81%`
- **Directional Split:** `LONG PF 0.4327` (`1,385t`), `SHORT PF 1.6819` (`4,440t`)

All reference figures from `946f9c8c` were reproduced exactly.
