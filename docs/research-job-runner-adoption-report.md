# Research Job Runner Adoption Report

**Branch:** `research/wade-sweep-robustness`  
**Date:** 2026-11-19  
**Standard CLI:** [scripts/research_job.py](file:///home/deploy/Signal-engine/scripts/research_job.py)  
**Core Module:** [services/research/signal_engine_research/job_runner.py](file:///home/deploy/Signal-engine/services/research/signal_engine_research/job_runner.py)

---

## 1. Audit of Long-Running Research Entry Points

All research, backtesting, validation, and data-preparation entry points in the repository were audited:

| Category | Entry Point | Current Execution Model | Integration / Standardization Status |
|---|---|---|---|
| **Detached Job CLI (Standard)** | [scripts/research_job.py](file:///home/deploy/Signal-engine/scripts/research_job.py) | Detached supervisor (`start_new_session=True`, `SIGHUP` ignored) | **Primary CLI** (`launch`, `status`, `logs`) |
| **Hypothesis Validation & Parameter Sensitivity & Walk-Forward** | [scripts/run_phase8_research_validation.py](file:///home/deploy/Signal-engine/scripts/run_phase8_research_validation.py) | Previously synchronous stdout-only script | **Integrated** with `ResumableExperiment.from_env()` (per-hypothesis stage checkpointing + atomic output publishing) and `--output` |
| **Backtest Execution (HTTP API)** | [services/research/signal_engine_research/api.py](file:///home/deploy/Signal-engine/services/research/signal_engine_research/api.py) (`POST /backtests`) | Synchronous FastAPI endpoint called by BullMQ worker | Preserved for single-dataset API/worker requests; batch runs use `scripts/research_job.py` |
| **Hypothesis Validation (HTTP API)** | [services/research/signal_engine_research/api.py](file:///home/deploy/Signal-engine/services/research/signal_engine_research/api.py) (`POST /hypotheses/{hypothesis_id}/validate`) | Synchronous FastAPI endpoint | Preserved for small interactive requests; multi-symbol/multi-timeframe runs use `scripts/research_job.py` |
| **Worker Queue Consumer** | [apps/worker/src/backtests.ts](file:///home/deploy/Signal-engine/apps/worker/src/backtests.ts) | BullMQ `backtests` queue -> `POST /backtests` | Preserved for application-triggered single backtests |
| **Strategy Ablation & Sweep Experiments** | Ad-hoc / experiment scripts (e.g., `/scratch/run_experiments.py`) | Previously synchronous `docker run --rm` (vulnerable to PTY disconnect) | Standardized on `scripts/research_job.py launch` + `ResumableExperiment` |
| **Historical Candle Backfill** | [scripts/backfill_staging_history.py](file:///home/deploy/Signal-engine/scripts/backfill_staging_history.py) | Network I/O script emitting SQL to stdout | Lightweight I/O; can be wrapped via `scripts/research_job.py` if needed |
| **ML Training & Evaluation** | None currently present in repository | N/A | Future ML training/evaluation scripts must use `scripts/research_job.py` + `ResumableExperiment` |

No duplicate execution frameworks were created; all detached CLI execution routes through [job_runner.py](file:///home/deploy/Signal-engine/services/research/signal_engine_research/job_runner.py) and [research_job.py](file:///home/deploy/Signal-engine/scripts/research_job.py).

---

## 2. Integration Changes

1. **[scripts/run_phase8_research_validation.py](file:///home/deploy/Signal-engine/scripts/run_phase8_research_validation.py)**:
   - Added `argparse` support for positional `candles_json` and optional `--output`.
   - Integrated `ResumableExperiment.from_env()`: when launched under `scripts/research_job.py`, each hypothesis (`CTB-SR-PIN-ENGULF`, `WADE-SWEEP-BMS`, `EMP-DAY-1`) is checkpointed as a completed stage (`save_stage` / `is_stage_completed` / `load_stage`), and the final aggregated JSON is atomically published via `publish_final()`.
   - Preserved backward compatibility when invoked directly without `job_runner`.

2. **[services/research/signal_engine_research/job_runner.py](file:///home/deploy/Signal-engine/services/research/signal_engine_research/job_runner.py)**:
   - Added explicit swap-exhaustion preflight and runtime monitoring (`min_free_swap_mb = 128.0`, `critical_free_swap_mb = 64.0` when `swap_total_mb > 0`) tailored for the 4-CPU / 4 GiB swap VPS profile.

3. **[services/research/tests/test_job_runner.py](file:///home/deploy/Signal-engine/services/research/tests/test_job_runner.py)**:
   - Added `test_preflight_swap_pressure_blocks_launch` to verify swap-pressure preflight blocking.

---

## 3. Resource & Concurrency Safeguards Verified

| Safeguard | Implementation | Verification |
|---|---|---|
| **Resource Preflight** | `collect_resource_snapshot()` + `check_preflight_resources()` checks `MemAvailable`, `SwapFree` (when swap > 0), `disk_free_gb`, and `load_per_cpu` | Verified via `test_preflight_resource_pressure_blocks_launch`, `test_preflight_swap_pressure_blocks_launch`, and live `ResourcePressureError` check |
| **Active-Job Concurrency Limit** | `max_concurrent_heavy_jobs = 1` inspects `list_jobs()` for active `running` jobs | Verified in unit tests; prevents simultaneous heavy runs on 4-CPU VPS |
| **Duplicate Prevention** | `fcntl.flock(LOCK_EX \| LOCK_NB)` on `job.lock` + `is_pid_alive()` + completed-output check | Verified via `test_detached_execution_logs_validation_and_duplicate_prevention` and live CLI `DuplicateExperimentError` |
| **Configuration Immutability** | `compute_experiment_id()` + `config_hash` in `config.json` | Verified via `test_deterministic_experiment_id_and_config_mismatch` (`ConfigMismatchError`) |
| **Persistent Logs** | `research/jobs/<experiment_id>/job.log` with `PYTHONUNBUFFERED=1` | Verified via `scripts/research_job.py logs` |
| **Atomic Output Publishing** | `tempfile.mkstemp` + `os.fsync()` + `os.replace()` + `validate_json_output()` | Verified via `test_publish_json_result_rejects_corrupt_or_empty` and live CLI output |
| **Checkpoint Recovery** | `ResumableExperiment` (`checkpoints/<stage>.json` + `last_completed_stage` in `status.json`) | Verified via `test_resumable_stage_checkpoints_across_failure` |
| **Failed-Job Reporting** | Non-zero exit sets `status: "failed"`, `exit_code`, `completed_at`, and `error` with `last_completed_stage` | Verified via `test_resumable_stage_checkpoints_across_failure` |
| **Non-Destructive Policy** | Never kills unrelated VPS processes (`sad_panini`, `se-pg-test`, etc.) | Enforced by design |

---

## 4. Test Verification

Executed inside `signal-engine-staging-research:local`:
```bash
docker run --rm -v /home/deploy/Signal-engine:/repo -w /repo/services/research \
  signal-engine-staging-research:local python3 -m pytest -v
```
- **Result:** `54 passed in 14.15s` (including all 6 tests in [test_job_runner.py](file:///home/deploy/Signal-engine/services/research/tests/test_job_runner.py)).
