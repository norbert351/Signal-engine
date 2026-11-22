# 04 — Complete Nine-View Browser Acceptance

**Browser:** Headless Chromium `133.0.6943.16` (`mcr.microsoft.com/playwright:v1.50.0-noble`)  
**Target:** `http://127.0.0.1:14402/api/v1/dashboard` (`signal-engine-api:candidate-signoff`)  
**Date:** 2026-11-22

---

## 1. Nine-View Acceptance Results

| View | Result | Verified Elements & Behavior | Screenshot |
|---|---|---|---|
| 1. Overview | PASS | `tradingExecution=false`, `autoApproveAllowed=false`, `TONUSDT=DISABLED`, `Host Resources`, `EXP-08` & `EXP-09` cards, API/AI badges | `01-overview-1440x900.png` |
| 2. Signals | PASS | Filter bar (`#f-search`, `#f-strat`, `#f-dir`, `#f-tf`, `#f-out`, `#f-ds`, `#f-sort`), pagination controls, empty-state handling in `se-pg-test` | `02-signals-1440x900.png` |
| 3. Strategies | PASS | `autoApproveAllowed=false` banner, strategy rows, click-through to Strategy Detail & back navigation | `03-strategies-1440x900.png` |
| 4. Market Intelligence | PASS | Tested all 8 symbols (`BTCUSDT`, `ETHUSDT`, `SOLUSDT`, `XRPUSDT`, `EUR_USD`, `GBP_USD`, `USD_JPY`, `XAU_USD`); honest `Insufficient closed candles` state in `se-pg-test` | `04-intelligence-1440x900.png` |
| 5. Analytics | PASS | `Cumulative Resolved Net R` section, `resolvedTrades` (`0`) matched live `/api/v1/analytics/performance` response | `05-analytics-1440x900.png` |
| 6. Research Lab | PASS | `Historical Backtest Runs`, `Walk-Forward & Robustness Summary`, `Promotion Decisions`, `Registered Hypotheses` | `06-research-1440x900.png` |
| 7. Experiments | PASS | Separate `EXP-09-HTF-A2-BFG-SHADOW-V1` (`f97254aabcaeb0b8`) & `EXP-08-FORWARD-SHADOW-V1` cards; staging DB not connected (`seededExperimentsPresent: false`) | `07-experiments-1440x900.png` |
| 8. Notifications | PASS | `In-App Notifications Only — Production Telegram Trading Alerts Disabled` banner and delivery backlog | `08-notifications-1440x900.png` |
| 9. Settings | PASS | `"tradingExecution": false`, `"autoApproveAllowed": false`, `"tonusdtDisabled": true`, System Health JSON, zero secrets | `09-settings-1440x900.png` |

## 2. Console, Page Errors & Network Summary

- **Page Errors (uncaught JS):** `0`
- **Failed Requests (`>= 500`):** `0`
- **Console Errors:** `6` expected `404` resource messages on `Experiments` view because `se-pg-test` has `0` rows in `research_forward_experiments`; `0` unexpected console errors.
- **Screenshots:** `13` PNG files generated under `/tmp/signal-engine-browser-screenshots/`.
