# Event Identity & Deduplication Report (Stage 2)

**Modules:**
- [packages/core/src/event-deduplication.ts](file:///home/deploy/Signal-engine/packages/core/src/event-deduplication.ts)
- [packages/database/src/event-signal-repository.ts](file:///home/deploy/Signal-engine/packages/database/src/event-signal-repository.ts)

---

## 1. Deduplication Architecture
1. **In-Memory & Replay Store:** `InMemoryEventDeduplicationStore` tracks registered `eventKey`s and `(eventKey, strategyKey)` consumption records for deterministic replay and unit testing.
2. **PostgreSQL Uniqueness Backstop:**
   - `market_events.event_key` has a `UNIQUE` constraint; `upsertCanonicalMarketEvent()` uses `ON CONFLICT DO NOTHING` inside a transaction.
   - `strategy_signals` enforces `UNIQUE (event_key, strategy_id, strategy_version, direction, timeframe)` and `UNIQUE (signal_key)`.
   - Concurrent workers or worker restarts cannot insert duplicate events or duplicate strategy signals.

## 2. Event-to-Signal Policy
- **Default Policy:** One signal per strategy per canonical event (`allowMultipleSignalsPerEvent = false`).
- **Cross-Strategy Independence:** Separate strategies may independently evaluate the same canonical event while preserving foreign-key traceability to `market_events.id`.
- **Rejection Audit:** Subsequent candles on an already-consumed event return `DUPLICATE_EVENT` or `EVENT_ALREADY_CONSUMED` and are persisted to `strategy_rejections`.
