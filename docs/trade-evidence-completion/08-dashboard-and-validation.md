# 08. Dashboard and Continuous Validation Integration

**Files:** `packages/core/src/nextgen-continuous-validation.ts`, `apps/api/src/dashboard.controller.ts`, `apps/api/src/dashboard.ui.ts`

- `evaluateDegradationFromTradeEvidence()` now returns `reconstructionCoverage` (`totalTrades`, `mfeCoveragePct`, `maeCoveragePct`, `exitRegimeCoveragePct`, `ambiguousCount`, `insufficientCandleCount`) separately from strategy performance.
- `GET /nextgen/trade-evidence` (`ng-trade-evidence-api-v2`) exposes `reconstructionCoverage`, `trackAExport`, and `parityResults` alongside replay and cluster statistics.
- `13. Trade Evidence` in `dashboard.ui.ts` displays MFE/MAE reconstruction coverage, ambiguous trade counts, exit regime distribution (`TREND_UP` / `TREND_DOWN` / `RANGE`), Track A strategy count, and `HYPOTHETICAL` / `DISABLED` banners.
