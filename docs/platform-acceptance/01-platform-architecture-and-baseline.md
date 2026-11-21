# 01 — Platform Architecture and Baseline

**Branch:** `acceptance/full-platform-validation` (branched from `b261a65`)  
**Repository:** `/home/deploy/Signal-engine`  
**Mode:** Read-Only Research & Predictive Signal Intelligence (`tradingExecution=false`, `autoApproveAllowed=false`)

## 1. System Topology
- **API (`apps/api`)**: NestJS 11 HTTP service (`api/v1` global prefix) with `AppModule` registering 14 controllers (`HealthController`, `SignalsController`, `InstrumentsController`, `StrategiesController`, `BacktestsController`, `PaperTradesController`, `SystemController`, `DocsController`, `NewsController`, `EventsController`, `EventTradingController`, `IntelligenceController`, `ResearchController`, `DashboardController`), global `RateLimitGuard` (120 req/min/IP), global `SafeExceptionFilter`, `securityHeadersMiddleware`, and `AdminGuard` / `DashboardGuard`.
- **Dashboard (`apps/api/src/dashboard.ui.ts`)**: 9-view institutional SPA served at `/api/v1/dashboard` (`1. Overview` through `9. Settings`).
- **Core Engine (`packages/core`)**: Deterministic indicators, market structure, liquidity, regime-v2, multi-timeframe alignment, cross-market correlation, signal pipeline, outcome-v3, portfolio accounting, cluster risk, qualification engine, DeepSeek AI research with deterministic fallback, and frozen `EXP-08` / `EXP-09` forward-shadow evaluators.
- **Database (`packages/database`)**: PostgreSQL + Drizzle ORM schema with unique/lookup/timestamp indexes across candles, signals, shadow evaluations, news/events, AI runs, and forward-shadow experiments.
- **Workers (`apps/worker`)**: BullMQ queues over Redis (`market-ingestion`, `market-scan`, `paper-tracking`, `backtests`, `notification-delivery`, `monitoring`, `shadow-evaluation`, plus 9 intelligence queues) with retry/backoff (`attempts: 3`, exponential backoff).
- **Research (`services/research`)**: Python 3.12 research & backtesting verification suite (`pytest`).

## 2. Baseline Environment & Constraints Verified
- **Staging API Container (`signal-engine-staging-api` on `127.0.0.1:4401`)**: Running an older pre-dashboard build (uptime ~2.6 days; `/api/v1/health` and `/api/v1/system/health` return `200`, while `/api/v1/dashboard/*` returns `404` because containers were not rebuilt/redeployed per non-deployment constraint).
- **Isolated Test DB (`se-pg-test` on `127.0.0.1:15532`)**: Used for all `@signal-engine/database` integration tests (`RUN_DB_INTEGRATION=1`).
- **Browser Automation**: `chromium` / `google-chrome` / `playwright` binaries are not installed on the VPS. Frontend script syntax, DOM bindings, API contracts, and responsive structure were verified via `DocsController` + `platform-acceptance.spec.ts` (`new Function(...)` JS parse validation and contract assertions).
- **Protected Experiments**: `EXP-08-FORWARD-SHADOW-V1` (`RUNNING`, `b62f70677f206c08`) and `EXP-09-HTF-A2-BFG-SHADOW-V1` (`RUNNING`, `f97254aabcaeb0b8`) verified untouched before and after acceptance testing.
