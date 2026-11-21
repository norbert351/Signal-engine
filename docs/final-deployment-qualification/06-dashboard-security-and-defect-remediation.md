# 06 — Dashboard Security and Defect Remediation

- **`DashboardGuard`** ([dashboard.guard.ts](file:///home/deploy/Signal-engine/apps/api/src/dashboard.guard.ts)): Enforces `DASHBOARD_ACCESS_TOKEN` (>= 16 chars) via `timingSafeEqual` on `x-dashboard-token`, `x-admin-api-key`, or `Authorization: Bearer`. Verified `HTTP 401` when unauthenticated or with invalid token, `HTTP 200` with valid token, and zero secrets in HTML/JS bundles.
- **Secret Redaction** ([security.ts](file:///home/deploy/Signal-engine/apps/api/src/security.ts)): Redacts `DEEPSEEK_API_KEY`, `DASHBOARD_ACCESS_TOKEN`, `DATABASE_URL`, `REDIS_URL`, `TELEGRAM_BOT_TOKEN`, `TWELVE_DATA_API_KEY`, `ADMIN_API_KEY`, `POSTGRES_PASSWORD`.
- **Previous Defects (`DEF-01`–`DEF-07` + `OPS-01`)**: All verified passing in `platform-acceptance.spec.ts` and `dashboard.controller.spec.ts`.
