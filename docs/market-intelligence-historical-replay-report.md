# Market Intelligence Historical Replay Report (Stage 10)

**Date:** 2026-11-20  
**Branch:** `feat/market-intelligence-enhancement`  
**Script:** [run_market_intelligence_replay.mjs](file:///home/deploy/Signal-engine/scripts/run_market_intelligence_replay.mjs)  
**Dataset:** `staging_candles_42465.json` (`42,465` candles, SHA-256 `f42b6b7339200ca1ca3dd6d165dc2c8354637ab4fd589da108f8cf706519a46c`)

---

## 1. Chronological Replay Methodology & Performance

- Replayed `BNBUSDT`, `BTCUSDT`, `ETHUSDT`, and `SOLUSDT` across `15m`, `1h`, `4h`, and `1d` strictly chronologically using only closed candles with `closeTime <= snapshotTimestamp`.
- **Snapshots Built:** `1,004` complete `MarketIntelligenceSnapshot`s (`intel-snap-v1`).
- **Total Replay Latency:** `29,285 ms` (`29.168 ms` average per multi-timeframe snapshot).
- **Data Quality:** All `16` `(symbol, timeframe)` streams (`BNBUSDT`, `BTCUSDT`, `ETHUSDT`, `SOLUSDT` x `15m/1h/4h/1d`) passed `assessMarketDataQuality()` with `state = HEALTHY`, `100%` completeness, `0` missing, `0` invalid.

---

## 2. Regime & Multi-Timeframe Distributions (`1,004` Snapshots)

- **Regimes (`4h` Primary):** `TRENDING_BEARISH` (`196`), `TRANSITIONING` (`187`), `VOLATILITY_CONTRACTION` (`186`), `RANGING` (`156`), `TRENDING_BULLISH` (`147`), `BREAKOUT` (`103`), `VOLATILITY_EXPANSION` (`26`), `CONSOLIDATING` (`3`).
- **Multi-Timeframe Alignment:** `PARTIAL_ALIGNMENT` (`521`), `TRANSITIONAL` (`385`), `CONFLICTING_STRUCTURE` (`48`), `STRONG_ALIGNMENT` (`28`), `COUNTERTREND_MOVEMENT` (`22`).
