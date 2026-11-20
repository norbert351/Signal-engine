# Signal Engine Performance Report (Stage 13)

**Date:** 2026-11-20  
**Host:** `4` CPUs, `7.8 GiB` RAM (`~3.1 GiB` available), `29.46 GiB` free disk

---

## 1. Measured Latencies & Resource Usage
- **Full-Market History Collection (`full-market-history-v1`):** `81,719` candles across `19` symbols (`76` streams) collected in `75 s` (`07:47:10Z` -> `07:48:25Z`), `peak_rss_mb = 175.79 MB`.
- **Snapshot Replay (`run_market_intelligence_replay.mjs`):** `1,004` multi-timeframe `MarketIntelligenceSnapshot`s built in `29,285 ms` (`29.168 ms` average per snapshot).
- **DeepSeek API Latency:** `944 ms` for minimal JSON-mode request (`51` tokens).
- **Workspace Test & Build:** `@signal-engine/core` (`74` tests) `5.72 s`; `pnpm typecheck` `19.43 s`; `pnpm test --concurrency=2` `9.15 s`.
