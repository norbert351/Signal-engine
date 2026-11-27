# 07 — Dashboard & Integration Improvements

**Date (UTC):** `2026-11-27T23:20Z`

---

## 1. New & Upgraded Dashboard Capabilities (`apps/api/src/dashboard.ui.ts`, `apps/api/src/dashboard.controller.ts`)

1. **Market Scanner & Data Health View (`2. Market Scanner`)**
   - Backed by `GET /api/v1/dashboard/market-health` and `GET /api/v1/intelligence/regimes`.
   - Displays every supported crypto (`19` active, `TONUSDT` disabled) and forex/metals (`5`) instrument with provider status, `1h` data quality state, candle count, missing candle estimate, data age, latest regime, signal eligibility (`ELIGIBLE` / `BLOCKED`), and last update timestamp.
2. **Signal Discovery & Signal Detail (`3. Signals`)**
   - Added `REJECTED_CANDIDATE` dataset filter option in Signal Explorer (`GET /api/v1/dashboard/signals?datasetType=REJECTED_CANDIDATE`).
   - Added `svgPriceLevelChart()` in Signal Detail fetching `GET /api/v1/instruments/:provider/:symbol/candles` and rendering price history with horizontal Entry, Stop-Loss, and TP1 reference lines.
3. **Market Intelligence (`5. Market Intelligence`)**
   - Added structured **AI Market Commentary** card displaying `DEEPSEEK LIVE` vs `DETERMINISTIC FALLBACK` and `CACHED` badges, summary, directional context, MTF alignment, supporting/conflicting evidence, and risks/invalidation.
4. **System Monitoring & Safety Settings (`10. System & Settings`)**
   - Replaced raw JSON dump with structured **System Status**, **AI Audit & Cost**, **Host Resources**, **Component & Worker Heartbeats** table, **5-State AI Provider Registry**, and **Safety Invariants**.
