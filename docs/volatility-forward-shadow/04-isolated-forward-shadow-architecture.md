# 04 — Isolated Forward Shadow Architecture (`EXP-08-FORWARD-SHADOW-V1`)

---

## 1. Isolation Guarantees
- **Dedicated Database Tables ([0020_isolated_forward_shadow.sql](file:///home/deploy/Signal-engine/packages/database/drizzle/0020_isolated_forward_shadow.sql)):**
  - `research_forward_experiments`
  - `research_forward_signals` (scoped by `research_experiment_id`, unique `signal_key`)
  - `research_forward_audit_logs`
- **Production Invariants Preserved:**
  - Existing `shadow_signal_evaluations` (`37` rows) untouched.
  - Existing `strategy_configs` (`6` total, `0` enabled, `0` approved) untouched.
  - Production BullMQ queues, Telegram outbox, and `tradingExecution=false` untouched.

---

## 2. Frozen Signal & Lifecycle Engine
- **Core Module:** [forward-shadow-engine.ts](file:///home/deploy/Signal-engine/packages/core/src/forward-shadow-engine.ts)
- **Frozen Config Hash:** `b62f70677f206c08` — verified before every evaluation; any mismatch aborts evaluation and logs `CONFIG_HASH_MISMATCH`.
- **Forward-Only Enforcement:** Rejects any candle with `closeTime <= experimentStartedAtMs` or `closeTime > nowMs`.
- **All Decisions Persisted:** Records accepted signals, rejected signals with explicit `rejection_reason`, data-quality skips (`SKIPPED_DATA_QUALITY`), `cluster_id`, `regime_snapshot_id`, `transition_id`, hypothetical sizing, `cost-v2-20bps`, and outcome/reconciliation state.
