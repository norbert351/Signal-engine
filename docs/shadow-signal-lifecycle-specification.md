# Shadow Signal Lifecycle & Price Path Integrity (Stages 2–4)

- **States (`packages/core/src/shadow-tracker.ts`):** `DETECTED`, `PENDING_CONFIRMATION`, `ACTIVE`, `TARGET_1_HIT`, `TARGET_2_HIT`, `STOP_LOSS_HIT`, `INVALIDATED`, `EXPIRED`, `CLOSED`, `CANCELLED`, `AMBIGUOUS_INTRABAR`.
- **Transition Validation:** Enforced by `VALID_SHADOW_TRANSITIONS` and `isValidShadowTransition()`. Every transition is persisted append-only in `shadow_signal_transitions` (`UNIQUE (evaluation_id, to_state, transition_timestamp)`).
- **Ambiguous OHLC Handling:** When both stop-loss and target are touched on the same candle, `evaluateShadowLifecycle()` checks complete lower-timeframe candles first; if unavailable, it classifies `AMBIGUOUS_INTRABAR` (`resolved: false`, `ambiguous: true`) and never awards a target-first win.
- **Gap-Through Realism:** `resolveFillPrice()` fills at `bar.open` when price gaps through stop-loss or target.
- **Immutability:** `preserved_levels` (`entry`, `stopLoss`, `targets`, `direction`) and `evaluated_at` are never mutated during outcome updates.
