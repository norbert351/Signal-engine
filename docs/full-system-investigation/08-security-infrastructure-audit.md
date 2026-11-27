# 08 — Security, Workers & Infrastructure Audit (Areas F & H)

**Files Audited:**
- `apps/worker/src/main.ts`, `queues.ts`, `monitoring.ts`, `telegram.ts`, `intelligence-worker.ts`, `health.ts`, `healthcheck.ts`
- `apps/api/src/admin.guard.ts`, `dashboard.guard.ts`, `rate-limit.guard.ts`, `security.ts`, `main.ts`
- `Dockerfile.api`, `Dockerfile.worker`, `docker-compose.yml`
- `scripts/backup-db.sh`, `restore-db.sh`, `test-backup-restore-drill.sh`

---

## 1. Workers & Automation (Area F)

### Verified Controls
- All 9 intelligence queues remain disabled by default (`resolveIntelligenceWorkerConfig` returns `disabled_by_default` unless `ENABLE_INTELLIGENCE_WORKER=true` or `WORKER_ROLE=intelligence`).
- Default `WORKER_ROLE=all` does not start intelligence queues.
- Telegram `deliverPending` skips if token missing, redacts secrets, caps retries at 8; `enqueuePrivateTestNotification` refuses production chat IDs; `enqueueGuardedIntelligenceNotification` blocks unauthorized/unapproved sends.

### Defects & Gaps
| ID | Severity | Location | Finding |
|---|---|---|---|
| WK-01 | **High** | `apps/worker/src/main.ts:221-235` | `attachListeners("scanner", shadowWorker)` overwrites `state.worker` set by `attachListeners("scanner", worker)`. If `market-scan` dies while `shadow-evaluation` stays up, `worker:scanner` still reports healthy. |
| WK-02 | **High** | `apps/worker/src/main.ts:268-295`, `monitoring.ts:470-477` | `intelligence` role sets `state.worker = startedIntel.workers[0]`, ignoring `workers[1..8]`, doesn't track `activeJobs`/`lastDurationMs`, and `EXPECTED_WORKERS` in `monitoring.ts` omits `worker:intelligence`. |
| WK-03 | **Medium** | `apps/worker/src/queues.ts:7-12,23-32`, `monitoring.ts:572-580` | Base 6 queues lack `defaultJobOptions` (`attempts`, `backoff`). Failed jobs have no DLQ and `checkQueuesAndBacktests` never sets `degraded` or emits an alert when `totalFailedJobs > 0`. |
| WK-04 | **Medium** | `apps/worker/src/intelligence-worker.ts:537-607` | Duplicate handlers across intelligence queues (`news-ingestion`/`news-normalization`/`news-analysis`/`ai-reasoning` all run `processRawNewsBatch`; `event-*` queues all run `processGlobalEventsBatch`), and no repeatable jobs registered. |
| WK-05 | **Medium** | `apps/worker/src/monitoring.ts:51-55,65-69`, `telegram.ts:76` | `emitAlert`/`resolveComponentAlerts` enqueue Telegram notifications unconditionally when `TELEGRAM_CHAT_ID(S)` is set (no opt-in flag), and `enqueuePrivateTestNotification` interpolates `options.label` into HTML without escaping. |

---

## 2. Security & Infrastructure Reliability (Area H)

### Verified Controls
- `AdminGuard` & `DashboardGuard` enforce >= 16-char secrets with SHA-256 + `timingSafeEqual`.
- Drizzle ORM / tagged `postgres` templates prevent SQL injection.
- `SafeExceptionFilter` & `securityHeadersMiddleware` redact secrets/SQL and set `nosniff`, `DENY`, `no-referrer`, `no-store`.
- `Dockerfile.api` & `Dockerfile.worker` run as non-root `USER node` with `HEALTHCHECK`.

### Defects & Gaps
| ID | Severity | Location | Finding |
|---|---|---|---|
| SE-01 | **High** | `apps/api/src/rate-limit.guard.ts:9-13` | `clientKey` trusts spoofable `x-forwarded-for` directly without trusted-proxy validation, allowing trivial rate-limit bypass. |
| SE-02 | **High** | `scripts/test-backup-restore-drill.sh:104-106` | Hardcodes outdated migration counts (`11\|24\|...` or `10\|25\|...`) vs **20** actual migrations in `packages/database/drizzle/`, causing the drill script to fail. |
| SE-03 | **Medium** | `apps/api/src/dashboard.guard.ts:8` | `DashboardGuard` fails open when `DASHBOARD_ACCESS_TOKEN` is unset (unlike `AdminGuard` which fails closed). |
| SE-04 | **Medium** | `apps/api/src/main.ts:22` | CORS `allowedHeaders` omits `x-dashboard-token` and `authorization`. |
| SE-05 | **Critical (Host)** | Host VPS (`free -h`, `uptime`) | Host swap is **99.6% full** (`17 MiB` free of `4.0 GiB`), load average `6.43` on 4 cores (`host:cpu` `error`), causing `EXP-08` cron preflight (`free_swap_mb >= 128`) to skip at `23:02:01Z`. |
