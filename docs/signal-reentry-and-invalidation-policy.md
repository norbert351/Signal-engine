# Signal Re-Entry & Invalidation Policy (Stage 5)

**Module:** [packages/core/src/reentry-policy.ts](file:///home/deploy/Signal-engine/packages/core/src/reentry-policy.ts)

---

## 1. Re-Entry Rules (`evaluateReentryPolicy`)
- **Same Event:** Blocked by default (`allowSameEvent: false`, `maxSignalsPerEvent: 1` -> `EVENT_ALREADY_CONSUMED`).
- **Active Open Evaluation:** Blocked for the same `(instrument, strategyKey)` while an active evaluation exists (`requireOneOpenPerSymbolStrategy: true` -> `REENTRY_COOLDOWN_ACTIVE`). Opposite direction on a new qualifying event is configurable (`allowOppositeDirectionOnNewEvent: true`).
- **Supplemental Bar Cooldown:** `minBarsBetweenSameDirection` can supplement canonical event identity but never replaces it.

## 2. Invalidation Rules (`evaluateEventInvalidation`)
Events transition non-destructively via append-only `market_event_transitions` to:
- `EXPIRED`: `evaluationTimestamp > event.expiresAtTimestamp`.
- `SUPERSEDED`: Opposite structural break confirmed after `event.confirmationTimestamp`.
- `INVALIDATED`: Protected structural level breached or data quality becomes `INVALID`/`UNAVAILABLE`.

Original event and signal price levels are never overwritten after creation.
