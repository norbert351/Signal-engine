# 03 — Shadow Scheduling Reliability

## 1. Protected Experiment Status (Verified Untouched)
- **`EXP-08-FORWARD-SHADOW-V1`**:
  - `state`: `RUNNING`
  - `configuration_hash`: `b62f70677f206c08`
  - `started_at`: `2026-11-21 08:09:40.278+00`
  - `last_evaluation_at`: `2026-11-21 20:02:11.274+00`
  - `last_ingestion_at`: `2026-11-21 20:02:06.445+00`
  - Cron: `2 * * * * /home/deploy/Signal-engine/scripts/run_forward_shadow_cron.sh >> /tmp/exp08-forward-shadow.log 2>&1`
  - Skipped executions: `2026-11-21T21:02:01Z SKIP resource_pressure free_swap_mb=109` and `2026-11-21T22:02:01Z SKIP resource_pressure free_swap_mb=12`.
- **`EXP-09-HTF-A2-BFG-SHADOW-V1`**:
  - `state`: `RUNNING`
  - `configuration_hash`: `f97254aabcaeb0b8`
  - `started_at`: `2026-11-21 21:18:53.815+00`
  - `last_evaluation_at`: `2026-11-21 21:19:04.366+00`
  - `last_ingestion_at`: `2026-11-21 21:18:55.391+00`
  - Cron: `2 */4 * * * /home/deploy/Signal-engine/scripts/run_exp09_forward_shadow_cron.sh >> /tmp/exp09-forward-shadow.log 2>&1`
  - First scheduled 4h cron trigger: `2026-11-22T00:02:00Z` (preflight checks `AVAIL_MEM_MB >= 512`, currently `2.8–3.2 GiB` available).
- **`research_forward_signals`**: `0` rows before and `0` rows after all tests.
