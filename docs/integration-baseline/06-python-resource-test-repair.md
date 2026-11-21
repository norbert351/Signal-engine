# 06 — Python Resource Test Repair

**Date:** 2026-11-21

## Root Cause
- Three unit tests in [test_job_runner.py](file:///home/deploy/Signal-engine/services/research/tests/test_job_runner.py) (`test_deterministic_experiment_id_and_config_mismatch`, `test_detached_execution_logs_validation_and_duplicate_prevention`, `test_resumable_stage_checkpoints_across_failure`) passed custom `ResourceLimits(...)` for RAM/disk/CPU, but omitted `min_free_swap_mb` (default `128.0 MB`) and called real `collect_resource_snapshot()`. When host free swap dipped to `110.7 MB`, those 3 unit tests failed with `ResourcePressureError`.
- `job_runner.py` was **not** weakened (`min_free_swap_mb = 128.0` remains enforced in production).

## Repair & Coverage
1. Isolated unit tests in `test_job_runner.py` via `monkeypatch` on `collect_resource_snapshot` returning a deterministic healthy snapshot (`4096 MB` RAM, `1024 MB` free swap, `50 GB` disk, `0.25` load/CPU).
2. Added `test_preflight_matrix_and_resource_recovery` covering healthy state, low RAM, low swap, low disk, high CPU load, job refusal under unsafe swap (`ResourcePressureError` + `paused_resource_pressure`), and recovery execution when swap recovers.
3. Added `test_real_host_resource_snapshot_diagnostic` to verify real host snapshot collection separately without assuming host swap headroom.
4. **Result:** All `68` Python tests in `services/research/tests/` pass (`68 passed in 21.70s`).
