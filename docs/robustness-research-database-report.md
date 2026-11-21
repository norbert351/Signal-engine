# Robustness Research Database Integrity Report (Stage 14)

**Date:** 2026-11-20  
**Schema:** [schema.ts](file:///home/deploy/Signal-engine/packages/database/src/schema.ts)  
**Migration:** [0019_robustness_and_forward_qualification.sql](file:///home/deploy/Signal-engine/packages/database/drizzle/0019_robustness_and_forward_qualification.sql)  
**Repository:** [robustness-repository.ts](file:///home/deploy/Signal-engine/packages/database/src/robustness-repository.ts)

---

## 1. Tables Added (Migration `0019`)

- `historical_dataset_versions` (`dataset_id` unique, `sha256`, `total_candles`)
- `robustness_experiments` (`experiment_id` unique, `dataset_hash`, `config_hash`, `enabled=false`, `approved=false`)
- `robustness_experiment_folds` (`fold_key` unique, indexed on `(experiment_id, fold_index)`)
- `dependence_analysis_results` (`analysis_key` unique, `raw_trade_count`, `effective_sample_size`, `ci_low`, `ci_high`)
- `forward_shadow_qualification_reports` (`report_key` unique, `total_candidates`, `active_evaluations`, `completed_outcomes`, `ambiguous_outcomes`)

Applied cleanly to `signal_engine_staging` while preserving all existing historical and shadow records (`37` `shadow_signal_evaluations`).
