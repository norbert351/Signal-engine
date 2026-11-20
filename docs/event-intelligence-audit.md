# Event & News Intelligence Audit (Stage 6)

**Date:** 2026-11-20  
**Modules:** [news-intelligence.ts](file:///home/deploy/Signal-engine/packages/core/src/news-intelligence.ts), [event-intelligence.ts](file:///home/deploy/Signal-engine/packages/core/src/event-intelligence.ts), [ai-engine.ts](file:///home/deploy/Signal-engine/packages/core/src/ai-engine.ts)

---

## 1. Source Verification & Deduplication Architecture (Preserved)
- **Source Categories:** Official central banks (`Federal Reserve`, `ECB`, `BOE`, `BOJ`), regulatory feeds (`SEC EDGAR`, `SEC Press Releases`), exchange notices (`Binance Announcements`), and wires/aggregators (`GDELT`, `Google News RSS`, `Yahoo Finance RSS`, `CoinDesk RSS`, `Cointelegraph RSS`).
- **Verification States:** `UNVERIFIED`, `SINGLE_SOURCE`, `CORROBORATED`, `CONFLICTING`, `OFFICIAL_SOURCE`, `RETRACTED`, `EXPIRED`.
- **Anti-Syndication & Leakage:** `titleFingerprint` and `contentHash` deduplicate syndicated copies so they are never counted as independent confirmation. Event evaluation enforces `publishedAt` / `scheduledAt` temporal ordering and unique `(news_event_id, symbol)` constraints.
