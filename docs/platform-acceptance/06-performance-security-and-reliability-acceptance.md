# 06 — Performance, Security and Reliability Acceptance (Area 5)

**Verdict:** **PASS WITH LIMITATIONS**

## 1. Performance & Resource Evidence
- **Live Staging API Timings (`http://127.0.0.1:4401`)**:
  - `GET /api/v1/health`: `HTTP 200`, `11.12 ms`
  - `GET /api/v1/system/health`: `HTTP 200`, `16.89 ms`
  - (`GET /api/v1/dashboard/*`, `/analytics/*`, `/notifications` returned `HTTP 404` on the running staging container because it runs an older pre-dashboard image.)
- **Staging Container Resource Usage (`docker stats --no-stream`)**:
  - `signal-engine-staging-postgres`: `108.9 MiB / 384 MiB` (`28.36%`)
  - `signal-engine-staging-api`: `40.96 MiB / 256 MiB` (`16.00%`)
  - `signal-engine-staging-redis`: `7.39 MiB / 384 MiB` (`1.92%`)
  - `signal-engine-staging-worker-*`: `31.22 MiB` to `69.93 MiB` per worker
- **Host Resources (`free -h`, `df -h .`)**:
  - RAM: `7.8 GiB` total, `4.7 GiB` used, `3.0 GiB` available
  - Swap: `4.0 GiB` total, `4.0 GiB` used, `12 MiB` free (critical bottleneck: `EXP-08` cron skipped at `21:02Z` and `22:02Z` with `SKIP resource_pressure free_swap_mb=109` / `12`)
  - Disk (`/dev/sda1`): `96G` total, `69G` used, `28G` available (`72%`)

## 2. Security Findings & Remediation
- **Dashboard Authentication (`DashboardGuard`)**: Implemented [dashboard.guard.ts](file:///home/deploy/Signal-engine/apps/api/src/dashboard.guard.ts) applied to [dashboard.controller.ts](file:///home/deploy/Signal-engine/apps/api/src/dashboard.controller.ts). When `DASHBOARD_ACCESS_TOKEN` (>= 16 chars) is set, enforces `timingSafeEqual` verification on `x-dashboard-token`, `x-admin-api-key`, or `Authorization: Bearer`. UI handles `401` via an in-browser `sessionStorage` prompt with zero embedded secrets.
- **Secret Redaction**: Added `DEEPSEEK_API_KEY`, `DASHBOARD_ACCESS_TOKEN`, `DATABASE_URL`, and `REDIS_URL` to `envSecrets` in [security.ts](file:///home/deploy/Signal-engine/apps/api/src/security.ts).
- **Existing Controls Verified**: `AdminGuard`, `RateLimitGuard` (120 req/min/IP, `/api/v1/health` exempt), `SafeExceptionFilter` (strips `stack`/`sql`/`parameters`), `securityHeadersMiddleware` (`X-Frame-Options: DENY`, `nosniff`, `no-referrer`, `Cache-Control: no-store`).

## 3. Reliability & Recovery
- `HealthController` returns `503 ServiceUnavailableException` when PostgreSQL is unreachable and recovers to `200`.
- `DashboardController.overview()` now surfaces `degraded: true, databaseAvailable: false` instead of masking DB outages as `0` counts.
- BullMQ queues (`apps/worker/src/queues.ts`) enforce `attempts: 3`, exponential backoff, and bounded retention (`removeOnComplete: 100`, `removeOnFail: 500`).
