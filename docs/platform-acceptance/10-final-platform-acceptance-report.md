# 10 — Final Platform Acceptance Report

**Branch:** `acceptance/full-platform-validation` (branched from `b261a65`)  
**Remediation Commit:** `69d79a9`  
**Date:** 2026-11-21

---

## A. Executive Summary
Signal Engine was audited end-to-end across all six acceptance areas. Seven defects (3 High, 4 Medium) were identified and remediated across `apps/api`, including fixing the broken `s.netR` field in the Analytics SVG chart, eliminating silent DB outage masking in Dashboard Overview, adding `DashboardGuard` token authentication and `DEEPSEEK_API_KEY` secret redaction, adding Signal Explorer sorting/pagination, adding `totalNetR` and strategy/timeframe/instrument analytics breakdowns, enforcing `isComplete` candle filtering in `toCoreCandles`, and structuring `EXP-08`/`EXP-09` experiment cycle cards. All safety invariants, strategy locks, and running forward-shadow experiments remain completely intact.

## B. Six-Area Acceptance Matrix
| Area | Classification | Evidence Summary |
|---|---|---|
| 1. Dashboard & User Experience | **PASS WITH LIMITATIONS** | All 9 views verified; 4 UI/API defects fixed & tested; no headless browser binary on VPS; staging container runs older image (`404` on `/dashboard/*`). |
| 2. Signal Generation & Lifecycle | **PASS** | Core (`120/120`), Worker (`35/35`), and DB integration (`13/13`) tests pass; deterministic identity, outcome-v3, and idempotency verified. |
| 3. Market Intelligence & Data Quality | **PASS WITH LIMITATIONS** | `TONUSDT` blocked; incomplete candle filter added; `4` live Twelve Data tests skipped to preserve credits; staging `candles` health currently `degraded` (`15` stale). |
| 4. AI, News & Event Intelligence | **PASS WITH LIMITATIONS** | Deterministic fallback, schema validation, circuit breaker, and news verification states verified; live DeepSeek API unverified because `DEEPSEEK_API_KEY` is unset. |
| 5. Performance, Security & Reliability | **PASS WITH LIMITATIONS** | `DashboardGuard`, `AdminGuard`, `RateLimitGuard`, `SafeExceptionFilter`, and secret redaction verified; low host free swap (`12 MiB` free) is an operational bottleneck. |
| 6. Experiment & Research Integrity | **PASS WITH LIMITATIONS** | `EXP-08` & `EXP-09` hashes/timestamps untouched; `69` Python research tests pass; `EXP-08` skipped recent cycles due to host swap pressure (`free_swap_mb=12`). |

## C. Defect Register Summary
7 defects recorded and resolved in [09-defect-remediation-register.md](file:///home/deploy/Signal-engine/docs/platform-acceptance/09-defect-remediation-register.md) (`DEF-01` through `DEF-07`).

## D. Test Evidence
- `pnpm build`: `5/5` tasks passed (`7.02s`).
- `pnpm typecheck`: `8/8` tasks passed.
- `@signal-engine/core`: `23` files, `120` passed (`8.53s`).
- `@signal-engine/api`: `6` files, `36` passed (`4.25s`).
- `@signal-engine/worker`: `3` files, `35` passed (`7.95s`).
- `@signal-engine/market-data`: `2` files passed, `1` skipped (`twelve-data.live.spec.ts`, `4` tests skipped); `44` passed, `4` skipped (`5.02s`).
- `@signal-engine/database` (`RUN_DB_INTEGRATION=1` on `se-pg-test`): `1` file, `13` passed (`7.06s`).
- `services/research`: `69` passed (`pytest -q`, `17.97s`).

## E. Performance & Resource Evidence
- Staging API `/api/v1/health`: `200` in `11.12 ms`; `/api/v1/system/health`: `200` in `16.89 ms`.
- Host RAM: `7.8 GiB` (`3.0 GiB` available); Swap: `4.0 GiB` (`12 MiB` free); Disk: `28G` free (`72%` used).

## F. Security Findings
- Added `DashboardGuard` (`DASHBOARD_ACCESS_TOKEN`), UI `401` session token prompt (zero embedded secrets), and `DEEPSEEK_API_KEY` / `DASHBOARD_ACCESS_TOKEN` / `DATABASE_URL` / `REDIS_URL` redaction in `security.ts`.

## G. Experiment Integrity
- `EXP-08-FORWARD-SHADOW-V1`: `RUNNING`, `b62f70677f206c08`, started `2026-11-21 08:09:40.278+00`, `0` signals before/after.
- `EXP-09-HTF-A2-BFG-SHADOW-V1`: `RUNNING`, `f97254aabcaeb0b8`, started `2026-11-21 21:18:53.815+00`, `0` signals before/after.

## H. Strategy Status
- `strategy_configs`: `6` total strategies, `0` enabled, `0` approved (`autoApproveAllowed=false`).
- `TONUSDT`: `enabled=f`, `available=f`.

## I. Remaining Limitations
1. No headless browser binary (`chromium`/`playwright`) installed on VPS for live DOM/viewport rendering.
2. Staging Docker container (`127.0.0.1:4401`) runs an older image (`HTTP 404` on `/dashboard/*`) due to the non-deployment constraint.
3. `DEEPSEEK_API_KEY` is unset (AI runs in `DETERMINISTIC_FALLBACK` mode).
4. `twelve-data.live.spec.ts` (`4` tests) skipped to preserve API credits; Forex/metals have `0` candles in staging.
5. Host swap exhaustion (`12 MiB` free) caused `EXP-08` cron skips at `21:02Z` and `22:02Z` (`SKIP resource_pressure`).

## J. Final Verdict
**ACCEPTED WITH LIMITATIONS**
