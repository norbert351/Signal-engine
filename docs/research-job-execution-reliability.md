# Research Job Execution Reliability & Detached Runner

## 1. Root Cause & Current WADE Experiment Inspection

### Why Interactive Disconnections Occurred
Long-running research jobs (such as the WADE-SWEEP-BMS multi-experiment sweep over the frozen 42,465-row dataset) were previously launched synchronously from an interactive Antigravity client session using `docker run --rm ... python3 /scratch/run_experiments.py`. When the interactive SSH/client session experienced `client_loop: send disconnect: Connection reset`:

- The interactive client lost its PTY and could no longer observe stdout/stderr or exit status.
- Because `docker run --rm` was reparented to PID `1`, the container continued running in the background (`sad_panini`), but without persistent host-side log redirection, stage checkpoints, atomic output publishing, or duplicate-execution locks.
- Furthermore, `--rm` causes Docker to delete the container and its logs immediately upon exit.

### Observed VPS & Experiment State (2026-11-19)
- **Previous baseline reproduction**: Completed (`baseline_repro.json`, 237,513 bytes; `stage2_3_audit.json`, 29,141 bytes in `/home/deploy/.gemini/antigravity-cli/brain/577af3aa-6c6c-4163-ad62-d9a91b75d769/scratch/`).
- **Frozen dataset preserved**: `staging_candles_42465.json` (9,596,464 bytes / 42,465 rows).
- **Active experiment**: Container `sad_panini` (`55fa967e226b`, image `signal-engine-staging-research:local`) running `python3 /scratch/run_experiments.py` (`EXP-WADE-BASE`), host parent PID `2143043` (reparented to PID `1`), child Python PID `2143141` (~93–114% CPU, ~85.6 MiB RAM).
- **Host resources**: 4 CPUs, 7.8 GiB RAM (~3.2 GiB available), 4.0 GiB swap (~263 MiB free), 30 GiB free disk on `/`, `systemd-run --user` unavailable due to no user D-Bus session / lingering for UID 1001.
- **Recovery action**: The active `sad_panini` container was monitored and **not** killed or duplicated.

---

## 2. Solution Architecture

Implemented a lightweight, zero-extra-infrastructure detached research job runner in:
- [job_runner.py](file:///home/deploy/Signal-engine/services/research/signal_engine_research/job_runner.py)
- [research_job.py](file:///home/deploy/Signal-engine/scripts/research_job.py) (CLI entrypoint)
- [test_job_runner.py](file:///home/deploy/Signal-engine/services/research/tests/test_job_runner.py)

Runtime job artifacts are stored under `research/jobs/<experiment_id>/` (ignored by git via [.gitignore](file:///home/deploy/Signal-engine/.gitignore)).

### Detached Execution & Survival Across Disconnects
- `launch_detached_job()` spawns a supervisor process (`python3 -m signal_engine_research.job_runner _supervise`) using `subprocess.Popen(..., start_new_session=True, stdin=subprocess.DEVNULL, stdout=log_fh, stderr=subprocess.STDOUT, close_fds=True)`.
- Calling `setsid` via `start_new_session=True` places the supervisor and child experiment in a new session (`sid != client_sid`), completely detached from the interactive PTY, so SSH/Antigravity disconnects (`SIGHUP`) do not terminate the job.
- `SIGHUP` is explicitly ignored in the supervisor.
- All stdout and stderr are streamed to persistent `research/jobs/<experiment_id>/job.log`.
- `status.json` records `experiment_id`, `config_hash`, `pid`, `pgid`, `child_pid`, `started_at`, `completed_at`, `exit_code`, `completed_stages`, `last_completed_stage`, and resource snapshots.

### Atomic & Validated Result Publishing
- Workers write results to a temporary file (`output.tmp.json` / `SIGNAL_ENGINE_OUTPUT_TMP`).
- On `exit_code == 0`, `publish_json_result()` parses and validates the JSON (non-empty structured object/array, plus optional custom validator) before atomically publishing to `output.json` via `tempfile` + `os.fsync()` + `os.replace()`.
- Corrupt or empty JSON outputs fail validation (`OutputValidationError`) and are never published over `output.json`.

---

## 3. Resource Monitoring & Preflight Guards

Before launching any job, `collect_resource_snapshot()` and `check_preflight_resources()` verify:
- **Available memory** (`/proc/meminfo` `MemAvailable`): must meet `max(min_available_mem_mb, estimated_memory_mb * 1.5)` (default `min_available_mem_mb = 768.0` MB).
- **Available disk space** (`shutil.disk_usage`): must meet `min_free_disk_gb` (default `2.0` GB).
- **CPU load** (`/proc/loadavg` / `os.cpu_count()`): `load_per_cpu <= max_load_per_cpu` (default `2.0`).
- **Dataset size estimate**: `estimate_dataset_stats()` measures dataset file size and projects memory footprint (`max(128.0, size_mb * 12.0)`).
- **Concurrency cap**: `max_concurrent_heavy_jobs = 1` prevents launching multiple memory-intensive experiments simultaneously.

If any preflight check fails, `launch_detached_job()` refuses to start, records `status: "paused_resource_pressure"` with exact reasons, raises `ResourcePressureError`, and **never kills unrelated VPS processes**.

During execution, the supervisor periodically samples host memory, CPU load, disk free space, and child process RSS (`/proc/<pid>/status` `VmRSS`) into `resources.jsonl` and `status.json`, logging warnings if `mem_available_mb < 256` MB or `disk_free_gb < 1.0` GB.

---

## 4. Resumability & Duplicate Prevention

- **Deterministic Experiment IDs**: `compute_experiment_id(name, config, dataset_path)` hashes canonicalized config JSON + resolved dataset path into `<slug>-<12-hex-sha256>`.
- **Config Immutability**: `config.json` persists `config_hash`. Attempting to reuse an existing `experiment_id` with different parameters raises `ConfigMismatchError` instead of silently restarting.
- **OS-Level Lock + PID Check**: `fcntl.flock(LOCK_EX | LOCK_NB)` on `job.lock` plus `is_pid_alive()` prevents duplicate concurrent execution (`DuplicateExperimentError`). Completed jobs return their existing `status.json` without re-running unless `--force-rerun` is explicitly passed.
- **Stage Checkpointing**: `ResumableExperiment` (`from_env()`, `is_stage_completed()`, `save_stage()`, `load_stage()`, `publish_final()`) writes each completed stage atomically to `checkpoints/<stage>.json` and updates `last_completed_stage` in `status.json`. On failure (`exit_code != 0`), the last completed stage is reported and preserved so subsequent runs skip completed stages.

---

## 5. CLI Usage

### Launch a Detached Experiment
```bash
python3 scripts/research_job.py launch \
  --name wade-sweep-bms \
  --config-json '{"hypothesis":"WADE-SWEEP-BMS","dataset":"staging_candles_42465.json"}' \
  --dataset /path/to/staging_candles_42465.json \
  --output /path/to/experiment_results.json \
  -- python3 /path/to/experiment_script.py
```

### Check Status Without Restarting
```bash
python3 scripts/research_job.py status
python3 scripts/research_job.py status --experiment-id <experiment_id>
```

### View Persistent Logs
```bash
python3 scripts/research_job.py logs --experiment-id <experiment_id> --tail 100
```

---

## 6. Verification Summary

- **Unit & Integration Tests**: `docker run --rm -v /home/deploy/Signal-engine:/repo -w /repo/services/research signal-engine-staging-research:local python3 -m pytest -v` — **53 passed** (including 5 new tests in `tests/test_job_runner.py` covering deterministic IDs, config mismatch rejection, resource preflight blocking, detached session execution, log persistence, JSON validation/atomic publishing, duplicate prevention, and resumable stage checkpointing across failure).
- **End-to-End CLI Verification**: Verified `scripts/research_job.py launch`, duplicate-launch rejection (`DuplicateExperimentError`), live `status` polling, persistent `logs` retrieval (stdout + stderr), detached session ID (`sid != client_sid`), and validated atomic JSON output publication.
