# Event & Signal Database Integrity Report (Stage 13)

**Schema:** [packages/database/src/schema.ts](file:///home/deploy/Signal-engine/packages/database/src/schema.ts)  
**Migration:** [packages/database/drizzle/0016_canonical_market_events_and_signal_integrity.sql](file:///home/deploy/Signal-engine/packages/database/drizzle/0016_canonical_market_events_and_signal_integrity.sql)  
**Repository:** [packages/database/src/event-signal-repository.ts](file:///home/deploy/Signal-engine/packages/database/src/event-signal-repository.ts)

---

## 1. Tables & Constraints Added
- `market_events`: `event_key UNIQUE`, indexes on `(instrument, timeframe, confirmation_timestamp)` and `(event_type, state, expires_at_timestamp)`.
- `market_event_transitions`: `event_id` FK -> `market_events(id)` (`ON DELETE CASCADE`), `UNIQUE (event_id, to_state, transition_timestamp)` for append-only audit history.
- `market_event_clusters`: `cluster_key UNIQUE`, index on `detection_timestamp`.
- `strategy_signals`: `signal_key UNIQUE`, `event_id` FK -> `market_events(id)` (`ON DELETE RESTRICT`), `UNIQUE (event_key, strategy_id, strategy_version, direction, timeframe)`.
- `strategy_signal_transitions`: `signal_id` FK -> `strategy_signals(id)` (`ON DELETE CASCADE`), `UNIQUE (signal_id, to_state, transition_timestamp)`.
- `strategy_evaluation_registry`: `strategy_id UNIQUE`, `enabled DEFAULT false`, `approved DEFAULT false`.
- `strategy_rejections`: `rejection_key UNIQUE`, indexes on `(rejection_code, evaluated_at)` and `(instrument, strategy_id, evaluated_at)`.

## 2. Staging Migration Verification
- Applied idempotent migration `0016` to isolated staging database `signal_engine_staging` (`signal-engine-staging-postgres`); all 7 tables verified present. Production database was not modified.
