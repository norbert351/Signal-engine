# 12 — Research Infrastructure and Reproducibility

---

## 1. Infrastructure Reused (Zero Duplicate Frameworks)
- **Parquet Catalog:** `dataset_version=extended-crypto-19-v2` (`304,304` rows, `76` Hive partitions, SHA-256 `b1aaea032388c82baafb9759247f5e42e878f4be77cbdcbd0b6f1127931459c6`).
- **Detached Job Runner:** [job_runner.py](file:///home/deploy/Signal-engine/services/research/signal_engine_research/job_runner.py) (`ResourceLimits` with `min_free_swap_mb = 128.0`, `min_available_mem_mb = 768.0`, `max_concurrent_heavy_jobs = 1`, config SHA-256 hashing, checkpoints, duplicate job prevention).
- **Authoritative TypeScript Pipeline:** [run_volatility_exhaustion_recovery.mjs](file:///home/deploy/Signal-engine/scripts/run_volatility_exhaustion_recovery.mjs) executes sequentially in `~6.5s` on the `4`-CPU / `7.8 GiB` RAM VPS without exceeding resource limits.

---

## 2. Preserved Machine-Readable Artifacts
- `recovery_results.json` — Full experiment registry outputs, 3-way partition metrics, walk-forward, dependence stats, cost sensitivity, stress tests, and qualification verdicts with SHA-256 `configHash` per experiment.
- `recovery_cluster_diagnostics.json` — All `76` causal crash clusters (`clusterId`, `severity`, `state`, `formationReason`, `memberSymbols`, `featureSnapshotHash`).
- `outcome_v3_mb_validation.json` & `surviving_candidates.json` — Frozen baseline evidence preserved unmodified.
