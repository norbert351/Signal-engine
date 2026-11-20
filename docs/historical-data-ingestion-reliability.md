# Historical Data Ingestion Reliability (Stage 1)

**Date:** 2026-11-20  
**Scripts & Modules:** [collect_full_market_history.mjs](file:///home/deploy/Signal-engine/scripts/collect_full_market_history.mjs), [backfill.ts](file:///home/deploy/Signal-engine/apps/worker/src/backfill.ts)

---

## 1. Resumability, Pacing & Quota Protection

- **Checkpointed Collection:** `collect_full_market_history.mjs` writes incremental progress per `(symbol, timeframe)` to `collect_checkpoint.json` and runs under the detached `research_job.py` supervisor (`full-market-history-v1`, `175.79 MB` peak RSS).
- **Rate Limiting:** `120 ms` between paginated Binance chunks and `150 ms` between streams; `0` HTTP `429` or `5xx` errors across all `76` streams.
- **Twelve Data Quota Guard:** Verified `/api_usage` (`718/800` used) before any fetch and aborted forex backfill to avoid breaching the `80`-credit safety margin.
