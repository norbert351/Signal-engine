# Dashboard & Decision-Support QA Report

## 1. Implemented UI & API Enhancements
- **Signal Explorer Filters (`apps/api/src/dashboard.ui.ts`):** Added `regime` text filter and UTC `from` / `to` date-range inputs wired to `/api/v1/dashboard/signals`.
- **Lifecycle Audit Trail (`renderSignalDetail`):** Replaced raw transition JSON dump with a structured `Lifecycle Transitions` table rendering `transitionTimestamp || timestamp || createdAt`, `fromState -> toState`, and `trigger || reason`.
- **Authoritative Strategy Portfolio Statuses (`apps/api/src/dashboard.controller.ts`, `dashboard.ui.ts`):** Added `authoritativeEligibilityStatus` via `resolveAuthoritativeQualificationStatus` and rendered `Eligibility` status badges (`QUALIFIED`, `SHADOW_ONLY`, `RESEARCH_RETAINED`, `INSUFFICIENT_EVIDENCE`, `RETIRED`).
- **Experiment Monitoring (Section 14):** Displays `EXP-08`, `EXP-09`, `EXP-10`, frozen hashes, `Live: NOT_QUALIFIED`, and `PASS`/`WARNING`/`FAIL`/`NOT_APPLICABLE`/`UNKNOWN` dimension badges.

## 2. Verification & QA Results
- `DashboardGuard` fail-closed authentication verified (`4/4` tests in `dashboard.guard.spec.ts`; `7/7` in `dashboard.controller.spec.ts`; `43/43` total in `@signal-engine/api`).
- Note: Running `signal-engine-staging-api` container was rebuilt and verified at `b804842`; a subsequent container rebuild is required to serve the newly added `from`/`to`/`regime` UI controls on port `4401`.
