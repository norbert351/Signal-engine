# 08. Repeated Execution and Reproducibility Audit

**Script:** `scripts/run_nextgen_continuous_validation.py`  
**Status:** PASS WITH MINOR REMEDIATION (non-atomic direct file write)

## 1. Execution & Concurrency Checks

| Check | Implementation | Result |
|---|---|---|
| Single-instance locking | `fcntl.flock(lock_file.fileno(), LOCK_EX \| LOCK_NB)` on `/tmp/signal-engine-nextgen-continuous-validation.lock` | PASS (exits `0` cleanly if locked) |
| Scheduling priority | `os.nice(10)` | PASS |
| Resource preflight | `read_mem_available_mb() >= 400.0`, exits `2` if blocked | PASS |
| Database load | Zero DB queries (reads frozen research JSON artifacts only) | PASS |
| Reproducibility (2 consecutive runs) | `generate_continuous_validation_report(Path("."))` compared excluding `generatedAt`, `loadAvg`, `memAvailableMb` | **PASS (`REPRODUCIBLE_IDENTICAL: True`)** |
| Atomic output write | Currently `DEFAULT_OUT_PATH.write_text(...)` directly | **MINOR DEFECT (Remediate with temp file + `os.replace`)** |
| Stale upstream detection | Not flagged in report metadata | **MINOR DEFECT (Remediate with `sourceTimestamps` age check)** |
