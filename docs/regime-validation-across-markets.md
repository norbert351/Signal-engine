# Market Regime Validation Across 19 Markets (Stage 3)

**Date:** 2026-11-20  
**Job:** `full-signal-val-v1` | **Dataset:** `full_crypto_19_dataset.json` (`81,719` candles, `19` crypto perpetuals, SHA-256 `bb96721fc06e6b51cd21da3c08ecaffd69cf6edac9b742efb1a6341b65719d45`)

---

## 1. Cross-Symbol `4h` Regime Distribution (`874` Sampled Windows)

- `TRENDING_BEARISH`: `177` (`20.25%`)
- `VOLATILITY_CONTRACTION`: `174` (`19.91%`)
- `RANGING`: `143` (`16.36%`)
- `TRANSITIONING`: `140` (`16.02%`)
- `TRENDING_BULLISH`: `112` (`12.81%`)
- `BREAKOUT`: `98` (`11.21%`)
- `VOLATILITY_EXPANSION`: `27` (`3.09%`)
- `CONSOLIDATING`: `3` (`0.34%`)

## 2. Findings
- Separating `volatilityState` (`EXPANSION | NORMAL | CONTRACTION`) from `regime` prevents volatility spikes from masking directional structure.
- Forex/metals (`EUR_USD`, `GBP_USD`, `USD_JPY`, `EUR_JPY`, `XAU_USD`) remain `UNAVAILABLE` due to Twelve Data quota protection (`718/800`).
