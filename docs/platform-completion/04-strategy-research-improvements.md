# 04 — Strategy Research & Validation Improvements

**Date (UTC):** `2026-11-27T23:20Z`

---

## 1. Strategy Registry & Qualification State

- All 6 original deterministic strategies (`ema-trend-pullback`, `range-breakout-retest`, `support-resistance-rejection`, `market-structure-continuation`, `trend-reversal-momentum`, `volatility-expansion-breakout`) and 3 event strategies remain `enabled=false, approved=false` (`autoApproveAllowed=false`).
- `services/research` (FastAPI Python research engine) provides historical backtesting, walk-forward validation, out-of-sample testing, explicit transaction cost/slippage/spread/funding simulation (`costs-v1`), drawdown analysis, trade dependence/clustering, and TS/Python parity (`tests/parity`).
- **Turbo Integration Fix (`turbo.json`):** Added `passThroughEnv: ["TEST_DATABASE_URL"]` to the `test` task so database integration tests run cleanly through `pnpm test` when `TEST_DATABASE_URL` is provided.
- **Protected Experiments:** `EXP-08` (`b62f70677f206c08`) and `EXP-09` (`f97254aabcaeb0b8`) remain completely untouched.
