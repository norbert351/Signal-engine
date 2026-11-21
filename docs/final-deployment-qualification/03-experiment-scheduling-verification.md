# 03 — Experiment Scheduling Verification

- **`EXP-08-FORWARD-SHADOW-V1`**:
  - `state`: `RUNNING`, hash `b62f70677f206c08`, started `2026-11-21 08:09:40.278+00`
  - `last_evaluation_at`: `2026-11-21 20:02:11.274+00`, `last_ingestion_at`: `2026-11-21 20:02:06.445+00`
  - Cron: `2 * * * * /home/deploy/Signal-engine/scripts/run_forward_shadow_cron.sh >> /tmp/exp08-forward-shadow.log 2>&1`
  - Skips: `21:02:01Z` (`free_swap_mb=109`), `22:02:01Z` (`free_swap_mb=12`)
- **`EXP-09-HTF-A2-BFG-SHADOW-V1`**:
  - `state`: `RUNNING`, hash `f97254aabcaeb0b8`, started `2026-11-21 21:18:53.815+00`
  - `last_evaluation_at`: `2026-11-21 21:19:04.366+00`, `last_ingestion_at`: `2026-11-21 21:18:55.391+00`
  - Cron: `2 */4 * * * /home/deploy/Signal-engine/scripts/run_exp09_forward_shadow_cron.sh >> /tmp/exp09-forward-shadow.log 2>&1` (preflight `AVAIL_MEM_MB >= 512`, satisfied)
- **`research_forward_signals`**: `0` rows before and after all verification steps.
