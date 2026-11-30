# 06. Dashboard and Evidence Explorer

**Endpoints & UI:** `GET /nextgen/trade-evidence` (`apps/api/src/dashboard.controller.ts`), `13. Trade Evidence` (`apps/api/src/dashboard.ui.ts`)  
**Status:** Implemented & Tested  

- Exposes materialized trade counts, frozen config hashes, raw/admitted/OOS counts, cluster counts & `nEff`, gross/net expectancy, PF, chronological max drawdown, overall & OOS cluster-adjusted 95% CIs, and clustering sensitivity (`TIME_WINDOW` vs `MARKET_EVENT` vs `SYMBOL_OVERLAP`).
- Explicitly displays `HYPOTHETICAL TRADE EVIDENCE EXPLORER`, `tradingExecution=false`, `actualUserAccountExposureKnown=false`, and `DISABLED` strategy state.
- Handles missing reports, insufficient clusters (`INSUFFICIENT`), and API errors cleanly without breaking sibling views.
