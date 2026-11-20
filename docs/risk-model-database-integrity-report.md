# Risk Model Database Integrity Report (Stage 14)

**Date:** 2026-11-20  
**Schema:** [schema.ts](file:///home/deploy/Signal-engine/packages/database/src/schema.ts)  
**Migration:** [0017_risk_modeling_and_trade_outcomes.sql](file:///home/deploy/Signal-engine/packages/database/drizzle/0017_risk_modeling_and_trade_outcomes.sql)  
**Repository:** [risk-repository.ts](file:///home/deploy/Signal-engine/packages/database/src/risk-repository.ts)

---

## 1. Tables Added (Migration `0017`)

| Table | Purpose | Unique / Idempotency Key |
|---|---|---|
| `risk_model_versions` | Versioned risk engine specifications | `version` (unique) |
| `risk_assessments` | Auditable per-signal risk & sizing snapshots (`actual_user_account_exposure_known=false`) | `assessment_key` (unique) |
| `hypothetical_positions` | Simulated trade outcomes with exit legs & cost model version | `position_key` (unique) |
| `trade_excursions` | MAE/MFE price, %, R, and timing metrics per position | `position_key` (unique) |
| `portfolio_equity_snapshots` | Chronological equity curve points per experiment | `(experiment_id, snapshot_timestamp, trade_id)` (unique) |
| `drawdown_events` | Peak-to-trough-to-recovery attribution records | Indexed by `(experiment_id, drawdown_pct)` |
| `strategy_risk_diagnostics` | Experiment summary, failure attribution, and qualification state | `experiment_id` (unique) |

---

## 2. Staging Verification

- Applied `0017_risk_modeling_and_trade_outcomes.sql` directly to `signal_engine_staging` (`CREATE TABLE` x7, `CREATE INDEX` x7 succeeded with exit code 0).
- Preserved all existing tables and records (`37` `shadow_signal_evaluations`, `0/6` strategies enabled/approved, `TONUSDT` disabled/unavailable).
- Built `@signal-engine/database` (`tsc -p tsconfig.json`) with 0 errors.
