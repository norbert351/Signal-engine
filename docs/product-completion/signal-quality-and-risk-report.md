# Signal Quality, Accuracy & Risk Validation Report

## 1. Signal-Level Validation & Hypothetical Sizing
- `validateSignalLevels` and `assessSignalRisk` enforce finite positive prices, directional SL/TP orientation for LONG and SHORT separately, gross/costed R:R, stop distance bounds, and candle completeness.
- `computeInitialRisk` and `computePositionSizing` (`packages/core/src/risk-engine.ts`) calculate hypothetical quantity, notional, and estimated round-trip cost with `actualUserAccountExposureKnown: false`.
- `evaluatePreSendGates` (`packages/core/src/signal-output.ts`) enforces tier eligibility, freshness, duplicate prevention, and `deliveryPaused`.

## 2. Deterministic Explanation vs. Optional AI
- `evaluateSignalWithIntelligence` produces the 15-dimension deterministic reasoning matrix.
- `buildDeterministicMarketResearchFallback` (`packages/core/src/deepseek-research.ts`) ensures deterministic operation when DeepSeek is unavailable; `validateAiContextNote` rejects AI notes hallucinating price levels >0.5% away from quantitative levels.

## 3. Outcome Tracking & Statistical Gates
- `evaluateShadowLifecycle` (`packages/core/src/shadow-tracker.ts`) tracks `DETECTED` → `ACTIVE` → `TARGET_1_HIT` / `TARGET_2_HIT` / `STOP_LOSS_HIT` / `EXPIRED` / `AMBIGUOUS_INTRABAR` with `mfePct`, `maePct`, `netR`, and append-only `transitions`, filtering strictly on `c.complete && c.closeTime > input.evaluatedAt` to prevent look-ahead bias.
- `FROZEN_STRATEGY_ELIGIBILITY_REGISTRY` remains authoritative; `RETIRED` and `INSUFFICIENT_EVIDENCE` strategies remain blocked regardless of caller-supplied labels.

## 4. Unresolved Limitations
- Live `paperTrades` tracking (`apps/worker/src/paper-tracker.ts`) records `realizedReturn` and `exitPrice` but does not yet persist `mfePct`/`maePct` columns (tracked in `shadow_signal_evaluations` and `trade-outcome.ts`).
