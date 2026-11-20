# Signal Generation Gap Analysis (Stage 0)

**Date:** 2026-11-20  
**Branch:** `feat/complete-signal-generation-engine`

| Gap ID | Severity | Area / Module | Current Behaviour | Required Implementation & Tests |
|---|---|---|---|---|
| `SG-GAP-01` | **CRITICAL** | Historical Coverage (`signal_engine_staging.market_candles`, `scripts/`) | Only 4 crypto symbols have history (`49,469` candles); `15` crypto & `5` forex/metals symbols have `0` candles. | Run resumable Binance USD-M backfill for all `19` enabled crypto symbols (`15m/1h/4h/1d`) & credit-budgeted Twelve Data fetch for `5` forex/metals symbols; record dataset hashes & coverage matrix. |
| `SG-GAP-02` | **HIGH** | Setup Detection Engine (`packages/core`) | No standalone setup lifecycle (`DETECTED -> DEVELOPING -> CONFIRMED -> INVALIDATED -> EXPIRED -> EVALUATED`) or setup deduplication. | Implement `setup-detector.ts` covering all 6 setup families with lifecycle state machine, expiry, invalidation, and unit tests. |
| `SG-GAP-03` | **HIGH** | Costed Signal Risk & Advisory Exposure (`packages/core/src/risk.ts`) | `validateRisk()` does not deduct fees, spread, slippage, or funding when checking effective R:R. | Add `assessSignalRisk()` computing cost-adjusted R:R, stop-distance bounds, data-quality/event blockers, and hypothetical overlap warnings. |
| `SG-GAP-04` | **MEDIUM** | DeepSeek Signal Explanation & Evaluation (`packages/core/src/deepseek-research.ts`) | General market research exists, but no signal-specific explanation builder or labelled evaluation benchmark. | Add `explainSignalWithDeepSeek()` + deterministic fallback + labelled evaluation suite measuring unsupported claims, latency, and cost. |
| `SG-GAP-05` | **HIGH** | Multi-Symbol Backtest & Ablation (`services/research`, `scripts/`) | Ablation only tested 2 strategies on 4 crypto symbols; all 6 v1 strategies need full-coverage backtesting, walk-forward, OOS, and ablation (A–I). | Run detached sequential backtest & ablation on expanded multi-market dataset; evaluate against `DEFAULT_PROMOTION_THRESHOLDS`. |
| `SG-GAP-06` | **HIGH** | Shadow Outcome Tracking (`packages/core`, `apps/worker`, `apps/api`) | `shadow_signal_evaluations` stores initial evaluation only; no outcome tracking (`TARGET_1_HIT`, `TARGET_2_HIT`, `STOP_LOSS_HIT`, `EXPIRED`, MAE/MFE). | Add deterministic shadow outcome tracker + reliability tests + read-only API/Telegram readiness formatting. |
| `SG-GAP-07` | **INFO** | Frontend Dashboard | No frontend app exists in this repo (`apps/api` and `apps/worker` only). | Document absence honestly; expose complete read-only JSON endpoints via NestJS API. |
