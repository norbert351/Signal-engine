# Milestone 6 Report — Dashboard, Alerts and User Experience

**Date (UTC):** `2026-11-27T23:28Z`  
**Status:** **Completed (with browser test limitation)**  
**Acceptance Verdict:** **PASSED WITH LIMITATIONS**

---

## 1. Starting State
- `DashboardController.liveMarkets()` and `dashboard.ui.ts` `renderOverview()` read `latestCloseTime` / `latest_close_time` instead of `candleFreshness()`'s `latest` column alias, rendering `null` / `"—"`.
- Signal Explorer showed `"0 total | showing 1–0"` on empty results.
- `renderIntelligence()` read `snap?.regime` instead of `snap?.regimeV2`.
- `renderSignalDetail()` mixed array/scalar `targetPrice` and read `snap.regime?.primary`.
- `apps/api/src/main.ts` CORS `allowedHeaders` omitted `x-dashboard-token` and `authorization`.

## 2. Work Completed
- Fixed `f.latest ?? f.latestCloseTime ?? f.latest_close_time` in `DashboardController.liveMarkets()` and `c.latest || c.latestCloseTime || c.latest_close_time` in `dashboard.ui.ts`.
- Fixed empty Signal Explorer pagination header (`0 total` without `showing 1–0`).
- Aligned `renderIntelligence()` (`snap?.regimeV2 || snap?.regime`) and `renderSignalDetail()` (`snap.regimeV2?.primaryRegime`, normalized `targets`).
- Added `"x-dashboard-token"` and `"authorization"` to CORS `allowedHeaders` in `apps/api/src/main.ts`.
- Added `latestCloseTime` assertion in `apps/api/src/dashboard.controller.spec.ts` and updated `apps/api/src/research.controller.spec.ts` for Milestone 5's strict `FAILED` gate.

## 3. Files Changed
- `apps/api/src/dashboard.controller.ts`
- `apps/api/src/dashboard.ui.ts`
- `apps/api/src/main.ts`
- `apps/api/src/dashboard.controller.spec.ts`
- `apps/api/src/research.controller.spec.ts`

## 4. Database Changes
- None.

## 5. Tests Run & Results
- `pnpm --filter @signal-engine/api build`: **passed**
- `pnpm --filter @signal-engine/api typecheck`: **passed**
- `pnpm --filter @signal-engine/api test -- --run`: **6 files, 37/37 tests passed**

## 6. Outstanding Problems & Known Limitations
- Playwright browser acceptance (`tests/browser/dashboard.spec.mjs`) was not executed against a newly built API container because staging containers are frozen per safety restrictions and host swap is at 17 MiB free.

## 7. Resource Impact
- Negligible.
