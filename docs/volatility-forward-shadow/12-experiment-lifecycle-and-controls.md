# 12 — Research Experiment Lifecycle and Controls

**States Supported:** `DRAFT`, `BASELINE_VERIFIED`, `READY`, `RUNNING`, `PAUSED`, `DEGRADED`, `COMPLETED`, `FAILED`, `CANCELLED`.  
**Audit Trail:** Every transition is persisted to `research_forward_audit_logs` (`0020_isolated_forward_shadow.sql`).

---

## Controlled Start & Pause Semantics
1. **No Auto-Start:** `run_forward_shadow_cycle.mjs` initializes `EXP-08-FORWARD-SHADOW-V1` in `READY` and exits without collecting forward observations until an explicit operator transition sets `state = 'RUNNING'` and `started_at = now()`.
2. **Pause / Resume:** Setting `state = 'PAUSED'` halts new signal generation while preserving all existing records, checkpoints, and pending outcome resolution.
3. **Configuration Lock:** Any change to `EXP-08-COMBINED` parameters requires a new `experiment_id` / `experiment_version`; hash drift triggers `CONFIG_HASH_MISMATCH` -> `DEGRADED`.
