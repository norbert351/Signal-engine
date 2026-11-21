# 08 — First Prospective Cycle Validation (`EXP-09-HTF-A2-BFG-SHADOW-V1`)

- **Status:** **`PENDING_SCHEDULED_EXECUTION`** (Pre-cycle checks complete at `2026-11-21T21:30:42Z`; awaiting `2026-11-22T00:02:00Z` rejection check and `2026-11-22T04:02:00Z` first fully prospective 4h evaluation).

## 1. Pre-Cycle Verification (`2026-11-21T21:30:42Z`)
- **Branch & Commit:** `research/htf-a2-final-verification` at `ab25afe` (`packages/core/dist/forward-shadow-engine.js:366` verified with `openTime < input.experimentStartedAtMs`).
- **EXP-09 DB State:** `RUNNING`, `configuration_hash = f97254aabcaeb0b8`, `started_at = 2026-11-21 21:18:53.815+00`, `last_evaluation_at = 2026-11-21 21:19:04.366+00`, `0` persisted signals.
- **Cron & Locks:** `2 */4 * * * /home/deploy/Signal-engine/scripts/run_exp09_forward_shadow_cron.sh >> /tmp/exp09-forward-shadow.log 2>&1` active; no active lock files.
- **Database & Redis:** `signal-engine-staging-redis` (`PONG`), `signal-engine-staging-postgres` healthy, all 10 staging containers `Up 2–4 days (healthy)`.
- **Resource Health:** `3.1 GiB` available RAM, `3.2 MiB` free swap (`vmstat` `si=0, so=0`), `28G` disk free (`72%`), `78%–81%` CPU idle.
- **EXP-08 Isolation:** `RUNNING`, `b62f70677f206c08`, `started_at = 2026-11-21 08:09:40.278+00`, `0` signals, hourly cron unchanged.

## 2. Scheduled Prospective Timeline (Not Yet Reached)
- **`2026-11-22T00:02:00Z`:** Expected to reject `2026-11-21T20:00Z–23:59:59.999Z` (`NO_ELIGIBLE_FORWARD_BAR`, `openTime < started_at`).
- **`2026-11-22T04:02:00Z`:** First **fully prospective** 4h candle (`2026-11-22T00:00:00.000Z–03:59:59.999Z`) evaluation.
