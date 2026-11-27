# 07 — Dashboard and API Audit (Area G)

**Files Audited:**
- `apps/api/src/dashboard.controller.ts`, `dashboard.ui.ts`, `dashboard.guard.ts`, `docs.controller.ts`, `main.ts`
- `apps/api/src/system.controller.ts`, `intelligence.controller.ts`, `research.controller.ts`, `signals.controller.ts`, `instruments.controller.ts`, `backtests.controller.ts`, `strategies.controller.ts`
- `packages/database/src/system-repository.ts`
- `tests/browser/dashboard.spec.mjs`

---

## 1. What Is Working

1. **Lightweight Terminal UI (`apps/api/src/dashboard.ui.ts`):** Self-contained HTML/CSS/JS terminal UI with 10 views (Overview, Signal Explorer, Signal Detail, Strategies, Market Intelligence, Analytics, Research, Experiments, Notifications, Settings, Market Scanner) and `svgPriceLevelChart` in Signal Detail.
2. **Backend Endpoints:** `DashboardController` exposes `overview`, `live-markets`, `market-health`, `signals`, `signals/:id`, `signals/:id/explain`, `market-intelligence`, and `research-diagnostics` with `tradingExecution: false`.

---

## 2. Defects & Gaps Found

| ID | Severity | Location | Finding |
|---|---|---|---|
| DA-01 | **High** | `apps/api/src/dashboard.controller.ts:537-544`, `dashboard.ui.ts:265` | **`latestCloseTime` Always `null` / `"—"`:** `candleFreshness()` (`system-repository.ts:97-109`) returns column alias `latest`, but `liveMarkets()` reads `f.latestCloseTime ?? f.latest_close_time ?? null` and `renderOverview()` reads `c.latestCloseTime \|\| c.latest_close_time`, omitting `latest`. |
| DA-02 | **High** | `apps/api/src/main.ts:22` | **CORS Blocks Dashboard Auth:** `allowedHeaders: ["content-type", "x-admin-api-key"]` omits `"x-dashboard-token"` and `"authorization"`. |
| DA-03 | **Medium** | `apps/api/src/dashboard.ui.ts:350,340-346` | **Signal Explorer Pagination & Filters:** Empty result renders `"0 total \| showing 1–0"`. UI lacks filter controls for `symbol`, `lifecycle`, `regime`, `from`, `to` even though backend `listDashboardSignals` supports them. |
| DA-04 | **Medium** | `apps/api/src/dashboard.ui.ts:438-447,550` | **Snapshot Field Mismatches:** `renderIntelligence` reads `snap?.regime` instead of `snap.regimeV2`. `renderSignalDetail` reads `snap.regime?.primary`, `snap.multiTimeframe?.alignment`, and `snap.newsEvents`, which do not match `buildMarketIntelligenceSnapshot` keys, and mixes array/scalar `targetPrice`. |
| DA-05 | **Medium** | `apps/api/src/dashboard.ui.ts:241-245` | **Stale AI Mode Badge:** `#ai-mode-badge` is only updated inside `renderOverview()`, so it stays `"AI: checking..."` if the user unlocks or navigates directly to another view. |
| DA-06 | **Medium** | `apps/api/src/*.controller.ts` | **Auth Guard Asymmetry:** `DashboardController` uses `@UseGuards(DashboardGuard)`, but read endpoints on `SystemController`, `IntelligenceController`, `ResearchController`, `SignalsController`, `InstrumentsController`, `BacktestsController`, `StrategiesController` do not. |
| DA-07 | **Medium** | `tests/browser/dashboard.spec.mjs`, `apps/api/src/docs.controller.ts` | Playwright suite only tests Views 1–9 (missing View 10 `scanner` and mobile/tablet overflow on `scanner`, `intelligence`, `settings`, `signal detail`). `docs.controller.ts` OpenAPI spec omits `/dashboard/*`, `/analytics/*`, `/notifications`, `/system/resources`, `/research/*`. |
