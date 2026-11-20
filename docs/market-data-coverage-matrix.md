# Market Data Coverage Matrix (Stage 1)

**Date:** 2026-11-20  
**Source:** `signal-engine-staging-postgres` (`signal_engine_staging.market_candles` + `instruments`)

---

## 1. Staging Database Coverage (`49,469` Total Candles)

| Symbol | Provider | Market | Enabled / Available | `1d` | `4h` | `1h` | `15m` | `5m` | `1m` | Window (`1d` First -> Last) |
|---|---|---|---|---:|---:|---:|---:|---:|---:|---|
| `BNBUSDT` | `binance_usdm` | `crypto_perpetual` | `true / true` | 302 | 1,086 | 2,190 | 3,002 | 1,164 | 4,623 | `2026-01-22` -> `2026-11-20` |
| `BTCUSDT` | `binance_usdm` | `crypto_perpetual` | `true / true` | 302 | 1,086 | 2,190 | 3,002 | 1,164 | 4,624 | `2026-01-22` -> `2026-11-20` |
| `ETHUSDT` | `binance_usdm` | `crypto_perpetual` | `true / true` | 302 | 1,086 | 2,190 | 3,002 | 1,164 | 4,623 | `2026-01-22` -> `2026-11-20` |
| `SOLUSDT` | `binance_usdm` | `crypto_perpetual` | `true / true` | 302 | 1,086 | 2,190 | 3,002 | 1,164 | 4,623 | `2026-01-22` -> `2026-11-20` |
| 15 Other Crypto (`ADAUSDT`..`XRPUSDT`) | `binance_usdm` | `crypto_perpetual` | `true / true` | 0 | 0 | 0 | 0 | 0 | 0 | Not yet backfilled in staging DB |
| `TONUSDT` | `binance_usdm` | `crypto_perpetual` | **`false / false`** | 0 | 0 | 0 | 0 | 0 | 0 | **Disabled & Unavailable (Preserved)** |
| `EUR_USD`, `GBP_USD`, `USD_JPY`, `EUR_JPY`, `XAU_USD` | `twelve_data` | `forex` | `true / true` | 0 | 0 | 0 | 0 | 0 | 0 | Not yet backfilled in staging DB |

---

## 2. Minimum Reliable Historical Window by Task

| Task / Primitive | Minimum Closed Bars Required | Staging Coverage Status |
|---|---|---|
| EMA20 / EMA50 / ATR14 / ADX14 | `>= 60` bars (`1d`, `4h`, `1h`, `15m`) | Met on `BNB/BTC/ETH/SOL` (`302–3,002` bars); `UNAVAILABLE` on unbackfilled symbols |
| Market Structure & Liquidity (`120`–`250` bar lookback) | `>= 200` bars | Met on `BNB/BTC/ETH/SOL` across `1d/4h/1h/15m` |
| Cross-Market Rolling Correlation (`60`-bar window) | `>= 60` synchronized bars | Met on `BNB/BTC/ETH/SOL`; forex requires Twelve Data backfill |
| Multi-Month Walk-Forward Research | `>= 1,000` bars (`1h`/`15m`) / `>= 300` (`1d`) | Met on `BNB/BTC/ETH/SOL` (frozen `42,465`-candle dataset + `49,469` staging DB candles) |
