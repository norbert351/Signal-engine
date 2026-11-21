# 02 — Dashboard and User Experience Acceptance (Area 1)

**Verdict:** **PASS WITH LIMITATIONS**

## 1. Nine-View Functional Inspection
1. **Overview (`1. Overview`)**: Displays separated Shadow Signals, `EXP-09`, `EXP-08`, Live Instruments (`/dashboard/live-markets`), Historical Backtests, Open Alerts, AI Provider Mode (`DETERMINISTIC_FALLBACK` when `DEEPSEEK_API_KEY` is unset), and Data Freshness.
   - *Defect Remediated*: `overview()` previously swallowed DB errors silently via `.catch(() => [])`. Added `degraded`, `databaseAvailable`, and `degradedReasons` in [dashboard.controller.ts](file:///home/deploy/Signal-engine/apps/api/src/dashboard.controller.ts) and an explicit `DATABASE UNAVAILABLE` banner in [dashboard.ui.ts](file:///home/deploy/Signal-engine/apps/api/src/dashboard.ui.ts).
2. **Signals (`2. Signals`)**: Searchable table with `evidenceRank`, direction, timeframe, datasetType, strategy, outcome, sorting (`newest`, `oldest`, `rr_desc`, `rank`), and `Prev`/`Next` pagination (`limit`/`offset`). Signal Detail renders AI Explanation (with `DETERMINISTIC FALLBACK` badge when `usedFallback=true`), lifecycle transitions, and the 15-Dimension Deterministic Reasoning Matrix.
   - *Defect Remediated*: Added `sortBy` in API + UI and `strategy`, `outcome`, and `Prev`/`Next` pagination controls in UI.
3. **Strategies (`3. Strategies`)**: Displays `HTF_HYPOTHESIS_SPECS` and `CORE_STRATEGY_REGISTRY` with `enabled=false`, `approved=false`, `autoApproveAllowed=false`, historical vs prospective status, and Strategy Detail drill-down.
4. **Market Intelligence (`4. Market Intelligence`)**: Interactive symbol selector (`BTCUSDT`, `ETHUSDT`, `SOLUSDT`, `XRPUSDT`, `EUR_USD`, `GBP_USD`, `USD_JPY`, `XAU_USD`, etc., blocking `TONUSDT`) calling `/dashboard/market-intelligence?symbol=...` for live causal Regime v2, Trend Diagnostics, Support/Resistance, Structure, Liquidity, MTF (`15m`/`1h`/`4h`/`1d`), Cross-Market, PDF Knowledge, and News/Events. Forex/metals with zero candles return `liveAnalysis: null` honestly.
5. **Analytics (`5. Analytics`)**: Strictly separates Historical Backtests, Shadow Evaluations, `EXP-08`, and `EXP-09`. Excludes `PENDING` and `AMBIGUOUS` outcomes from win-rate, profit factor, expectancy, and drawdown.
   - *Defect Remediated*: Fixed `dashboard.ui.ts` reading `s.realizedNetR` instead of `s.netR` for the cumulative Net R SVG chart (`svgLineChart`), and added `totalNetR` + `breakdowns` (`byStrategy`, `byTimeframe`, `byInstrument`) in `/analytics/performance`.
6. **Research Lab (`6. Research Lab`)**: Surfaces `/backtests`, `/research/robustness-summary`, `/research/promotion/decisions`, and `/research/hypotheses`.
7. **Experiments (`7. Experiments`)**: Separate `EXP-09` (`f97254aabcaeb0b8`) and `EXP-08` (`b62f70677f206c08`) cards showing state, config hash, start time, `lastIngestionAt`, `lastEvaluationAt`, `lastReconciliationAt`, `nextScheduledExecutionUtc`, prospective observations, pending/resolved outcomes, and `lastError`.
8. **Notifications (`8. Notifications`)**: In-app alerts, shadow worker failures, audit logs, delivery backlog, and `productionTelegramAlertsEnabled=false`.
9. **Settings (`9. Settings`)**: Read-only safety invariants, AI mode, and system health; no trading or auto-approval controls.

## 2. Limitations
- **No Headless Browser Binary**: `chromium` / `playwright` is absent on the VPS, so live visual rendering across viewports could not be executed in a real browser. Mitigated via JS syntax verification (`new Function`) and full API/UI contract tests in [platform-acceptance.spec.ts](file:///home/deploy/Signal-engine/apps/api/src/platform-acceptance.spec.ts).
- **Staging Container Image Age**: Live staging container (`127.0.0.1:4401`) runs an older image lacking the new `/dashboard/*` routes (`HTTP 404` on `/api/v1/dashboard/overview`) because rebuilding/redeploying containers is out of scope.
