# 05. Strategy Selection Layer, Dashboard Integration & Safety Verification

## Deterministic Selection Engine (`packages/core/src/strategy-selection-engine.ts`)

- `selectActionableSignal` enforces:
  1. Fresh market data (`STALE_MARKET_DATA` -> `NO_TRADE`)
  2. Strict qualification gate (`qualificationStatus === "QUALIFIED"`, blocking `RETIRED`, `INSUFFICIENT_EVIDENCE`, and `RESEARCH_RETAINED`)
  3. Regime suitability (`suitableRegimes.includes(currentRegime)`)
  4. Direction conflict resolution (`CONFLICTING_QUALIFIED_DIRECTIONS` -> `NO_TRADE`)
  5. Independent confirmation count deduplicated by `correlationGroup`

## Dashboard Integration

- `GET /nextgen/trade-evidence` (`ng-trade-evidence-api-v5`) in `apps/api/src/dashboard.controller.ts` now exposes `portfolioClassification`, `catalogueValidation`, and `exp10IndependentReview`.
- `apps/api/src/dashboard.ui.ts` renders the **Original & Open-Source Strategy Catalogue (Archive-Validated)** table inside Section `13. Trade Evidence`.

## Protected State Verified

- `EXP-08-FORWARD-SHADOW-V1`: `RUNNING` (`b62f70677f206c08`, cron `2 * * * *`)
- `EXP-09-HTF-A2-BFG-SHADOW-V1`: `RUNNING` (`f97254aabcaeb0b8`, cron `2 */4 * * *`)
- `EXP-10-SWING-1D-DONCHIAN-SHADOW-V1`: `OWNER_APPROVED`, `started_at = NULL`, `6c454019d7daddf2`, `0` crons, `EXP10_ENABLED` unset
- `bot_runtime_state.telegram_signal_delivery.paused = true` (`security:final_hardening`)
- `TONUSDT`: `enabled = false, available = false`
