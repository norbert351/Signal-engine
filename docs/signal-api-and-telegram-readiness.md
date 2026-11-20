# Signal API & Telegram Readiness (Stage 11)

**Date:** 2026-11-20  
**Modules:** [signals.controller.ts](file:///home/deploy/Signal-engine/apps/api/src/signals.controller.ts), [intelligence.controller.ts](file:///home/deploy/Signal-engine/apps/api/src/intelligence.controller.ts), [format.ts](file:///home/deploy/Signal-engine/apps/worker/src/format.ts)

---

## 1. Read-Only API Endpoints
- `GET /api/v1/signals` & `GET /api/v1/signals/:id`: cursor-paginated signal history, entry/SL/TP, R:R, quality factors, invalidation, rationale.
- `GET /api/v1/intelligence/snapshots`, `/regimes`, `/cross-market`, `/shadow-evaluations`: read-only intelligence snapshots, regime observations, cross-market correlations, and non-publishing shadow evaluations.
- No secrets or provider credentials are exposed.

## 2. Telegram Formatting Readiness
- Updated `formatSignalMessage()` in `apps/worker/src/format.ts` to support `marketRegime`, `higherTimeframeContext`, `riskWarnings`, and `snapshotId` alongside `symbol`, `direction`, `timeframe`, `entry`, `stop`, `targets`, `rewardRisk`, `rationale`, `invalidation`, `expiresAt`, and `"Signal only. No trade has been placed."`.
- Added `DEEPSEEK_API_KEY` to `redactSecretsFromText()`.
- **Publication Gate:** Production Telegram delivery was **not** invoked; all strategies remain disabled (`0` eligible live signals).
