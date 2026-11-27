# 05 — Forward Signal Evaluation Improvements

**Date (UTC):** `2026-11-27T23:20Z`

---

## 1. Intrabar Collision & Ambiguity Handling (`apps/worker/src/paper-tracker.ts`, `apps/worker/src/paper-math.ts`)

- **Previous Gap:** `processPaperTrades()` checked `stopHit` before `targetHit` on each bar, silently assuming stop-first when both stop-loss and target were touched within the same candle.
- **Fix Implemented:**
  - Extracted pure deterministic `resolvePaperBarOrder()` in `apps/worker/src/paper-math.ts`.
  - When both stop-loss and target are touched on the same bar, `paper-tracker.ts` queries chronological `1m` lower-timeframe candles within `[bar.openTime, bar.closeTime]` to resolve true event order when available.
  - If `1m` candles are unavailable or both levels are touched within the same `1m` bar, `paper-tracker.ts` closes the paper record with `outcome = "ambiguous"`, `closedReason = "ambiguous_intrabar"`, updates signal status to `"AMBIGUOUS"`, and records an `AMBIGUOUS_INTRABAR` `signal_events` audit entry instead of assuming a favorable or arbitrary outcome.
- **Dataset Separation:** Backtest results, `SHADOW_EVALUATION`, `PROSPECTIVE_SHADOW` (`EXP-08` and `EXP-09`), and paper trades remain strictly separated.
