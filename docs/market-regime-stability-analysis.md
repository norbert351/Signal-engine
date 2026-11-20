# Market Regime Stability Analysis (Stage 2.1)

**Date:** 2026-11-20  
**Module:** [regime-engine-v2.ts](file:///home/deploy/Signal-engine/packages/core/src/regime-engine-v2.ts) (`analyzeRegimeSeriesStability`)  
**Dataset:** `full_crypto_19_dataset.json` (`BTCUSDT`, `ETHUSDT`, `SOLUSDT` across `1h`, `4h`, `1d`)

---

## 1. Regime Transition Frequency & Persistence

| Symbol | Timeframe | Snapshots | Trend Transitions | Transitions / 100 Bars | Avg Duration (Bars) | False Transition Rate (<=3-bar flip-flop) |
|---|---|---:|---:|---:|---:|---:|
| `BTCUSDT` | `1h` | `1,439` | `212` | `14.73` | `6.76` | `24.53%` |
| `ETHUSDT` | `1h` | `1,439` | `208` | `14.45` | `6.89` | `18.27%` |
| `SOLUSDT` | `1h` | `1,439` | `231` | `16.05` | `6.20` | `21.21%` |
| `BTCUSDT` | `4h` | `939` | `138` | `14.70` | `6.76` | `25.36%` |
| `ETHUSDT` | `4h` | `939` | `133` | `14.16` | `7.01` | `27.82%` |
| `SOLUSDT` | `4h` | `939` | `117` | `12.46` | `7.96` | `19.66%` |
| `BTCUSDT` | `1d` | `244` | `27` | `11.07` | `8.71` | `22.22%` |
| `ETHUSDT` | `1d` | `244` | `32` | `13.11` | `7.39` | `18.75%` |
| `SOLUSDT` | `1d` | `244` | `38` | `15.57` | `6.26` | `36.84%` |

**Finding:** Trend regime persistence averages `6.2–8.7` bars with `18%–37%` short flip-flop transitions when EMA20/EMA50 or ADX hovers near threshold boundaries.
