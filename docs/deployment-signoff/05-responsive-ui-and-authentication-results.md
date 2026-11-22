# 05 — Responsive UI and Authentication Results

**Commit:** `c06da48`  
**Date:** 2026-11-22

---

## 1. Viewport Testing Results

| Viewport | Dimensions | Overview Horizontal Overflow | Signals Horizontal Overflow | Result |
|---|---|---|---|---|
| Desktop | `1440 × 900` | `false` | `false` | PASS |
| Laptop | `1366 × 768` | `false` | `false` | PASS |
| Tablet | `768 × 1024` | `false` | `false` | PASS |
| Mobile | `390 × 844` | `false` | `false` | PASS |

## 2. UI & Responsive Fixes Implemented (`apps/api/src/dashboard.ui.ts`)

1. Wrapped all data `<table>` elements in `.table-wrap { overflow-x: auto; width: 100%; }` so wide tables scroll inside `.card` rather than overflowing the viewport.
2. Updated `.grid` and `.split` to use `minmax(min(100%, 210px), 1fr)` / `minmax(min(100%, 340px), 1fr)` and added `@media (max-width: 900px)` / `@media (max-width: 640px)` rules for compact sidebar wrapping, single-column `.kv` rows, and bounded filter inputs.
3. Updated `renderExperiments()` to fetch `EXP-08-FORWARD-SHADOW-V1/performance` and `EXP-08-FORWARD-SHADOW-V1/signals` symmetrically with `EXP-09`.
4. Fixed `401` login UX to clear invalid `sessionStorage` tokens, display `"Invalid or expired dashboard access token."`, and support `Enter` key submission.

## 3. Authentication & Browser Security Verification

- `GET /api/v1/dashboard` (HTML shell): `200`, `DASHBOARD_ACCESS_TOKEN` not embedded in HTML.
- `GET /api/v1/dashboard/overview` (unauthenticated): `401`.
- `GET /api/v1/dashboard/overview` (wrong token): `401`; UI displays explicit invalid-token banner.
- Valid token via `#tok-in` / `#tok-save`: Unlocks dashboard and renders all 9 views.
- Secret scan across HTML and rendered views: `0` leaks (`DEEPSEEK_API_KEY`, `ADMIN_API_KEY`, `POSTGRES_PASSWORD`, `TWELVE_DATA_API_KEY`, `TELEGRAM_BOT_TOKEN`).
