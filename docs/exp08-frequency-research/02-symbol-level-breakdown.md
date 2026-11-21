# 02 — Symbol-Level Breakdown (`EXP-08`)

**Universe:** `19` active Binance USD-M perpetuals (`TONUSDT` excluded)  
**Evaluated Bars per Symbol:** `8,738` (`52.14` weeks; `2025-11-20T23:00:00.000Z` – `2026-11-20T21:59:59.999Z`)

| Symbol | Shock-Down Events | Stabilization Events (Uncond.) | Raw Qualifying Setups | Raw / Week | Raw / 1,000 Bars | Accepted Candidates | Accepted / Week |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `AVAXUSDT` | 37 | 2,175 | 25 | 0.4795 | 2.8611 | 10 | 0.1918 |
| `ETHUSDT` | 41 | 2,316 | 24 | 0.4603 | 2.7466 | 14 | 0.2685 |
| `BNBUSDT` | 32 | 2,259 | 22 | 0.4219 | 2.5177 | 9 | 0.1726 |
| `DOGEUSDT` | 35 | 2,217 | 21 | 0.4028 | 2.4033 | 8 | 0.1534 |
| `SOLUSDT` | 34 | 2,197 | 21 | 0.4028 | 2.4033 | 5 | 0.0959 |
| `BCHUSDT` | 34 | 2,283 | 19 | 0.3644 | 2.1744 | 11 | 0.2110 |
| `BTCUSDT` | 29 | 2,295 | 19 | 0.3644 | 2.1744 | 8 | 0.1534 |
| `LINKUSDT` | 28 | 2,164 | 17 | 0.3260 | 1.9455 | 4 | 0.0767 |
| `ADAUSDT` | 28 | 1,970 | 16 | 0.3069 | 1.8311 | 3 | 0.0575 |
| `ARBUSDT` | 22 | 2,008 | 16 | 0.3069 | 1.8311 | 4 | 0.0767 |
| `LTCUSDT` | 29 | 2,216 | 16 | 0.3069 | 1.8311 | 6 | 0.1151 |
| `UNIUSDT` | 24 | 2,165 | 15 | 0.2877 | 1.7166 | 6 | 0.1151 |
| `SUIUSDT` | 27 | 2,173 | 14 | 0.2685 | 1.6022 | 1 | 0.0192 |
| `OPUSDT` | 23 | 1,956 | 13 | 0.2493 | 1.4878 | 4 | 0.0767 |
| `XRPUSDT` | 23 | 2,113 | 13 | 0.2493 | 1.4878 | 6 | 0.1151 |
| `DOTUSDT` | 20 | 1,912 | 12 | 0.2301 | 1.3733 | 7 | 0.1343 |
| `TRXUSDT` | 18 | 2,345 | 12 | 0.2301 | 1.3733 | 7 | 0.1343 |
| `APTUSDT` | 18 | 2,077 | 9 | 0.1726 | 1.0300 | 1 | 0.0192 |
| `NEARUSDT` | 14 | 1,991 | 8 | 0.1534 | 0.9155 | 4 | 0.0767 |
| **Total / Mean** | **516** | **40,832** | **312** | **5.9839** *(sum)* | **1.8793** *(mean)* | **118** | **2.2631** *(sum)* |

### Observations
- **Highest raw frequency:** `AVAXUSDT` (`25`, `0.48/wk`), `ETHUSDT` (`24`, `0.46/wk`), `BNBUSDT` (`22`, `0.42/wk`).
- **Lowest raw frequency:** `NEARUSDT` (`8`, `0.15/wk`), `APTUSDT` (`9`, `0.17/wk`), `DOTUSDT`/`TRXUSDT` (`12`, `0.23/wk`).
- **Cluster-risk attrition:** High-beta alts that fire simultaneously during BTC-led selloffs (`SUIUSDT` `14 -> 1`, `APTUSDT` `9 -> 1`, `ADAUSDT` `16 -> 3`) lose most raw setups to `max_per_cluster = 2`, whereas `ETHUSDT` (`24 -> 14`) and `BCHUSDT` (`19 -> 11`) retain higher acceptance shares.
