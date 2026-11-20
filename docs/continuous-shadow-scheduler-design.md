# Continuous Shadow Scheduler Design (Stage 1)

- **Queue:** `shadow-evaluation` in `apps/worker/src/queues.ts` (`attempts: 3`, exponential backoff `5000 ms`).
- **Worker:** Wired under `scanner` role in `apps/worker/src/main.ts` (`repeat: { every: SHADOW_EVAL_INTERVAL_MS ?? 300_000 }`, `jobId: "repeat-shadow-evaluation"`, plus initial run `initial-shadow-evaluation`).
- **Incremental Checkpointing:** `shadow_checkpoints` tracks `(symbol, timeframe)` -> `last_candle_close_time`, skipping unchanged candles on subsequent cycles.
- **Job Audit:** `shadow_job_runs` records `RUNNING`, `RETRYING`, `COMPLETED`, `PARTIAL`, `FAILED`, `duration_ms`, `instruments_processed`, `instruments_skipped`, `setups_detected`, `evaluations_created`, and `outcomes_updated`.
