# 00. Starting State and Baseline Verification

**Audit Timestamp:** 2026-11-30T19:47:00+01:00  
**Repository:** `/home/deploy/Signal-engine`  
**Branch:** `feat/crypto-signal-pipeline`  
**Starting HEAD:** `f337e6ebdee360fe295a77355951e8fd28ae7e04` (`f337e6e`)  

## 1. Git & Working Tree State

- Branch: `feat/crypto-signal-pipeline`
- HEAD: `f337e6e` (`docs: finalize next-generation intelligence programme`)
- Pre-existing untracked files preserved untouched:
  - `docs/forward-validation-and-shadow-qualification/11-comprehensive-operational-verification.md`
  - `research/backfill_nextgen_checkpoint.json`

## 2. Host & Resource Baseline

- Memory (`free -m`): `7941 MB` total, `4658 MB` used, `3282 MB` available; Swap: `4095 MB` total, `446 MB` free.
- CPU PSI (`/proc/pressure/cpu`): `some avg10=67.44 avg60=52.64 avg300=47.14`
- Memory PSI (`/proc/pressure/memory`): `some avg10=0.00 avg60=0.02 avg300=0.04`
- Disk (`df -h /`): `96G` total, `78G` used, `18G` available (`82%` used).
- Docker containers: Production (`signal-engine-postgres-1`, `signal-engine-redis-1`, `signal-engine-api-1`, 6 workers, `signal-engine-research-1`) and Staging (`signal-engine-staging-postgres`, `signal-engine-staging-redis`, `signal-engine-staging-api`, 6 staging workers, `signal-engine-staging-research`) plus `se-pg-test` (`0.0.0.0:15532->5432/tcp`) all up.

## 3. Protected-State Verification

| Check | Expected | Observed | Status |
|---|---|---|---|
| `EXP-08-FORWARD-SHADOW-V1` | `RUNNING`, `b62f70677f206c08` | `RUNNING`, `b62f70677f206c08` | PASS |
| `EXP-09-HTF-A2-BFG-SHADOW-V1` | `RUNNING`, `f97254aabcaeb0b8` | `RUNNING`, `f97254aabcaeb0b8` | PASS |
| `EXP-10-SWING-1D-DONCHIAN-SHADOW-V1` | `OWNER_APPROVED`, `6c454019d7daddf2`, `started_at = NULL` | `OWNER_APPROVED`, `6c454019d7daddf2`, `started_at = NULL` | PASS |
| `EXP-10` cron & env | No cron, `EXP10_ENABLED` unset | Only `EXP-08` & `EXP-09` in `crontab -l`; `EXP10_ENABLED` unset | PASS |
| `TONUSDT` | `enabled = false`, `available = false` | `f`, `f` in both prod & staging DBs | PASS |
| Original 6 `strategy_configs` | All `DISABLED` | All 6 `enabled = f, approved = f` | PASS |
| `tradingExecution` | `false` | `false` (API `/system/health` & artifacts) | PASS |
| Isolated test DB (`se-pg-test`) | Accepting connections | `/var/run/postgresql:5432 - accepting connections` | PASS |
| Redis (`prod` & `staging`) | `PONG` | `PONG`, `PONG` | PASS |
