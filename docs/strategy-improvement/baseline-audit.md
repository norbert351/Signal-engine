# Signal Engine — Phase 1 Baseline Audit & Research Environment Snapshot

**Audit Timestamp (UTC):** `2026-12-04T21:37:00Z` (`2026-12-04T22:37:00+01:00`)
**Branch:** `research/strategy-improvement-and-evidence`
**Starting HEAD:** `2cd694d9079f7f7c6fc6e77c8d3242df6bc62f65` (matches expected)

---

## 1. Environment, Database & Infrastructure State

- **Disk (`/dev/sda1`):** `96G` total, `80G` used, `17G` available (`83%` used).
- **Memory:** `7,941 MiB` RAM (`3,052 MiB` available), `4,095 MiB` swap (`310 MiB` free).
- **PostgreSQL (`signal-engine-staging-postgres`):** Up and reachable.
- **Redis (`signal-engine-staging-redis`):** Healthy (`PONG`).
- **Telegram Safety State:**
  - `bot_runtime_state.telegram_signal_delivery.paused = true`
  - `TELEGRAM_DELIVERY_ENABLED = UNSET` inside `signal-engine-staging-worker-notifications`
  - `0` strategies `QUALIFIED` or `APPROVED_FOR_TELEGRAM` in `FROZEN_STRATEGY_ELIGIBILITY_REGISTRY`
- **Historical Archive (`snap-46d5ca6a3d242516`):** Verified intact (`19` symbols, `15m`/`1h`/`4h`/`1d`, `0` corrupt snapshots).

---

## 2. Protected Experiments & Monitoring State (`2026-12-04`)

| Experiment ID | State | Config Hash | Unique Obs. Days | Accepted / Rejected | Resolved / Unresolved | Operational Status |
|---|---|---|---:|---:|---:|---|
| `EXP-08-FORWARD-SHADOW-V1` | `RUNNING` | `b62f70677f206c08` | `4 / 30` | `5 / 20` | `5 / 0` | `HEALTHY_WITH_SIGNALS` (latest `2026-12-03`) |
| `EXP-09-HTF-A2-BFG-SHADOW-V1` | `RUNNING` | `f97254aabcaeb0b8` | `11 / 30` | `23 / 220` | `18 / 5` | `HEALTHY_WITH_SIGNALS` (latest `2026-12-04`) |
| `EXP-10-SWING-1D-DONCHIAN-SHADOW-V1` | `RUNNING` | `6c454019d7daddf2` | `1 / 30` | `0 / 0` | `0 / 0` | **`MISSED` (`MISSED_SCHEDULED_EXECUTION`)** |

- **Monitoring Status (`2026-12-04T21:15:06.655Z`):** **`DEGRADED`** due to `EXP-10-SWING-1D-DONCHIAN-SHADOW-V1: MISSED_SCHEDULED_EXECUTION`.
- **Root Cause Observed in `/tmp/exp10-forward-shadow.log`:**
  - `/bin/sh: 1: /home/deploy/Signal-engine/scripts/run_exp10_forward_shadow_cron.sh: Permission denied` (3 occurrences: Dec 2, Dec 3, Dec 4 at `00:08 UTC`) because `scripts/run_exp10_forward_shadow_cron.sh` lacks the executable bit (`-rw-r--r--`).
  - Per protected-experiment rules, the script and missed days were **not** modified or backfilled; this defect is reported for owner-authorized `chmod +x` remediation.

---

## 3. Strategy Registry Baseline (`FROZEN_STRATEGY_ELIGIBILITY_REGISTRY`)

- **34 registered strategies:** `22` `RETIRED`, `7` `INSUFFICIENT_EVIDENCE`, `4` `RESEARCH_RETAINED`, `1` `SHADOW_ONLY`, `0` `QUALIFIED`.
- **Open Audit Finding (Medium):** `resolveAuthoritativeQualificationStatus` in `packages/core/src/strategy-selection-engine.ts:55-64` falls back to `callerStatus` when `strategyId` is absent from `FROZEN_STRATEGY_ELIGIBILITY_REGISTRY`.
