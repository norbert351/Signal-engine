# Signal Engine — Controlled Telegram Launch Readiness & Rollback Runbook

**Date (UTC):** `2026-12-02`
**Current Public Delivery State:** **PAUSED / DISABLED** (`bot_runtime_state.telegram_signal_delivery.paused = true`, `TELEGRAM_DELIVERY_ENABLED` unset, `0` strategies `APPROVED_FOR_TELEGRAM`).

---

## 1. Verified Infrastructure Readiness

- **Private Telegram Acceptance:** **PASSED** (`priv-accept-1796168285810`, `provider_message_id = "30"`, `TP1_HIT` reply `provider_message_id = "31"` with `reply_to_message_id = "30"`, idempotency & worker restart verified).
- **Publication Gate Controls (`apps/worker/src/telegram-gate.ts` & `packages/core/src/strategy-selection-engine.ts`):**
  - Global DB pause (`bot_runtime_state.telegram_signal_delivery.paused`) overrides all lower-level approvals.
  - Explicit `TELEGRAM_DELIVERY_ENABLED === "true"`, allowed `NODE_ENV`, `runtimeAuthorized === true`, and `readRedisAuthorization() === true` (fail-closed) are all mandatory.
  - `resolveAuthoritativeQualificationStatus` prevents any caller-supplied status from bypassing `FROZEN_STRATEGY_ELIGIBILITY_REGISTRY`.
  - Pre-send gates (`evaluatePreSendGates`) enforce data freshness, R:R bounds, stop-loss bounds, duplicate prevention, correlation caps, and atomic outbox persistence before transport dispatch.
- **Message Format (`formatCryptoSignalHtml` in `packages/core/src/signal-output.ts`):** Includes instrument, direction, timeframe, strategy & version, entry zone, stop-loss, TP1–TP3 targets, R:R, qualification rationale, HTF context, explicit invalidation condition, risk warnings, unique `signalId`, signal generation timestamp (`createdAt`), and market data candle timestamp (`candleCloseTime`), with AI commentary strictly isolated and price-checked (`validateAiContextNote`).
- **Private Public-Launch Simulation (`apps/worker/src/telegram-launch-simulation.spec.ts`):** Verified all 9 scenarios (approved fixture, rejected R:R fixture, stale data, duplicate enqueue, insufficient-evidence strategy, `RETIRED` strategy, paused delivery, `403` dead-lettering, and worker restart idempotency).

---

## 2. Exact Activation Prerequisites (All Mandatory)

1. At least one strategy passes **all** statistical gates (`evaluateQualificationMaturity === "QUALIFIED_FOR_REVIEW"`) and has an independently audited evidence package.
2. Explicit owner authorization updates the authoritative registry (`APPROVED_FOR_TELEGRAM`) and activates the strategy's publication template (`publicationStatus: "ENABLED"`, `approvalAuditReference` populated).
3. Target public chat ID (`TELEGRAM_CHAT_ID`) and admin IDs (`TELEGRAM_ADMIN_IDS`) are verified in `.env.staging` / production env without printing secrets.
4. Redis authorization key and `TELEGRAM_DELIVERY_ENABLED=true` are explicitly enabled only for the authorized launch window.
5. `bot_runtime_state.telegram_signal_delivery.paused` is set to `false` by explicit owner action (or authorized owner `/resume` command after env flag is set).

---

## 3. Controlled Rollout Procedure

1. Enable **one** approved strategy first with conservative `maxSignalFrequency` and `approvedInstruments` (excluding `TONUSDT`).
2. Run pre-launch health check (`docker compose ps`, `getMe`, `getChat`, Redis auth check, DB pause check).
3. Enable `TELEGRAM_DELIVERY_ENABLED=true` and recreate only `worker-notifications`.
4. Unpause `bot_runtime_state.telegram_signal_delivery` (`paused = false`) and confirm `/status` reports healthy state.
5. Monitor first 24–72 hours of `notification_deliveries`, `signal_gate_rejections`, `notification_dead_letters`, and lifecycle replies.

---

## 4. Immediate Pause, Rollback & Suspension Procedures

- **Immediate Pause (Fastest):** Issue owner `/pause` command in Telegram or set `bot_runtime_state.telegram_signal_delivery.paused = true` in PostgreSQL. Takes effect on the next outbox evaluation immediately (global pause overrides all approvals).
- **Hard Environment Disable / Rollback:** Remove/unset `TELEGRAM_DELIVERY_ENABLED` in `.env.staging`, recreate `worker-notifications`, and set `readRedisAuthorization` key to disabled.
- **Per-Strategy Suspension Criteria:**
  - Any look-ahead, data corruption, or price-invalidation bug.
  - Persistent delivery failure / dead-letter spike (`>= 3` consecutive non-429 failures).
  - Realized prospective drawdown exceeding `20%` or material negative drift relative to validated OOS baseline.
