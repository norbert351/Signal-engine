# 03 — EXP-08 Isolation and Safety Report

Verified read-only on `signal_engine_staging` at `2026-11-21T21:24:16Z`:
- **EXP-08-FORWARD-SHADOW-V1:** `state = RUNNING`, `configuration_hash = b62f70677f206c08`, `started_at = 2026-11-21 08:09:40.278+00`, `last_evaluation_at = 2026-11-21 20:02:11.274+00`, `0` forward signals, hourly cron `2 * * * *` unchanged.
- **EXP-09 Isolation:** Separate experiment ID (`EXP-09-HTF-A2-BFG-SHADOW-V1`), separate cron (`2 */4 * * *`), separate lock (`/tmp/exp09-htf-a2-bfg-shadow-v1.lock`), separate log (`/tmp/exp09-forward-shadow.log`).
- **Safety Invariants:** `tradingExecution = false`, `autoApproveAllowed = false`, `strategy_configs` `enabled/approved = 0`, `TONUSDT` `enabled=f, available=f`, `0` Twelve Data credits used, `.env.staging` untouched, no push/merge/deploy.
