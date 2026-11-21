# 01 — EXP-09 Cycle-by-Cycle Operational Log

- **Experiment ID:** `EXP-09-HTF-A2-BFG-SHADOW-V1`
- **Frozen Config Hash:** `f97254aabcaeb0b8`
- **Started At (UTC):** `2026-11-21T21:18:53.815Z`
- **Cron Schedule:** `2 */4 * * * /home/deploy/Signal-engine/scripts/run_exp09_forward_shadow_cron.sh >> /tmp/exp09-forward-shadow.log 2>&1`

| Cycle | UTC Timestamp | Finalized 4h Bar | Healthy / Evaluated | Skipped (Reason) | Signals Persisted | Pending / Resolved | State / Hash |
| :---: | :--- | :--- | :---: | :---: | :---: | :---: | :--- |
| **1 (Initial)** | `2026-11-21T21:18:54Z` -> `21:19:04Z` | `None` (latest closed 1h bar `20:59:59.999Z <= started_at`) | `0 / 19` | `19` (`DATA_STALE` / `NO_FORWARD_BARS_AFTER_EXPERIMENT_START`) | `0` | `0 / 0` | `RUNNING` / `f97254aabcaeb0b8` |
| **2 (Scheduled)** | `2026-11-22T00:02:00Z` (Pending) | `2026-11-21T20:00Z–23:59:59.999Z` | Pending | Pending | Pending | Pending | Pending |
