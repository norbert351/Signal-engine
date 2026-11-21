# 05 — Dashboard Defects and Remediation

All 7 defects identified during full platform acceptance (`69d79a9`) plus resource observability (`b1fc4cb`) are preserved and verified:
1. **DEF-01 (High)**: `renderAnalytics` `s.realizedNetR` -> `s.netR` fix for cumulative Net R SVG chart.
2. **DEF-02 (High)**: `overview()` `degraded` / `databaseAvailable` / `degradedReasons` + UI `DATABASE UNAVAILABLE` banner.
3. **DEF-03 (High)**: `DashboardGuard` (`DASHBOARD_ACCESS_TOKEN` via `timingSafeEqual`) + UI `401` `sessionStorage` prompt + `DEEPSEEK_API_KEY` / `DASHBOARD_ACCESS_TOKEN` / `DATABASE_URL` / `REDIS_URL` redaction in [security.ts](file:///home/deploy/Signal-engine/apps/api/src/security.ts).
4. **DEF-04 (Medium)**: Signal Explorer `sortBy` (`newest`, `oldest`, `rr_desc`, `rank`) + `strategy`/`outcome`/`Prev`/`Next` pagination.
5. **DEF-05 (Medium)**: `totalNetR` and `breakdowns: { byStrategy, byTimeframe, byInstrument }` in `/analytics/performance`.
6. **DEF-06 (Medium)**: `toCoreCandles` `.filter((row) => row.isComplete)` defense-in-depth.
7. **DEF-07 (Medium)**: Structured `EXP-08`/`EXP-09` cycle cards in `renderExperiments`.
8. **OPS-01 (Enhancement)**: `GET /api/v1/system/resources` + Overview `Host Resources` card (`b1fc4cb`).
