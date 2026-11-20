# Regime Research Database Integrity Report (Stage 13)

**Date:** 2026-11-20  
**Schema:** [schema.ts](file:///home/deploy/Signal-engine/packages/database/src/schema.ts)  
**Migration:** [0018_regime_research_and_specialization.sql](file:///home/deploy/Signal-engine/packages/database/drizzle/0018_regime_research_and_specialization.sql)  
**Repository:** [regime-repository.ts](file:///home/deploy/Signal-engine/packages/database/src/regime-repository.ts)

---

## 1. Tables Reused & Added

- **Reused:** `market_regime_observations` (from `schema.ts`), `market_intelligence_snapshots`, `strategy_signals`, `shadow_signal_evaluations`.
- **Added (Migration `0018`):**
  1. `market_regime_transitions` (`transition_key` unique, indexed on `(instrument, timeframe, transition_timestamp)`).
  2. `strategy_regime_evaluations` (`evaluation_key` unique, indexed on `(strategy_id, timeframe, trend_state)`).
  3. `specialization_experiments` (`experiment_id` unique, `enabled=false`, `approved=false`).
  4. `specialization_experiment_results` (`result_key` unique, indexed on `(experiment_id, cost_model_version)`).

## 2. Staging Verification

- Applied `0018_regime_research_and_specialization.sql` to `signal_engine_staging` (`CREATE TABLE` x4, `CREATE INDEX` x3 succeeded with exit code 0).
- Preserved all `37` existing `shadow_signal_evaluations`, `0/6` strategies enabled/approved, and `TONUSDT` disabled/unavailable.
