# 01. Dispatch Architecture Audit

## Findings

1. **Duplicate HTTP `api.telegram.org` transport paths**:
   - `apps/worker/src/telegram.ts` (`deliverPending`, called by BullMQ `"notification-delivery"` worker in `apps/worker/src/main.ts:294`) called `fetch("https://api.telegram.org/bot.../sendMessage")` directly without checking `botRuntimeState.telegram_signal_delivery.paused`, `TELEGRAM_DELIVERY_ENABLED`, or runtime authorization.
   - `apps/worker/src/telegram-pipeline.ts` (`deliverOutboxWithTransport` and `handleOwnerTelegramCommand`) also called `transport.sendMessage(...)` without checking `botRuntimeState.telegram_signal_delivery.paused` at execution time.
2. **Fail-open defaults on missing DB row**:
   - `apps/worker/src/telegram-pipeline.ts` (`handleOwnerTelegramCommand`) and `apps/api/src/dashboard.controller.ts` (`observability.deliveryPaused`) used `?? false` when `botRuntimeState` had no row for `telegram_signal_delivery`.

## Remediation

- Created authoritative fail-closed gate module `apps/worker/src/telegram-gate.ts` (`evaluateTelegramDispatchAuthorization`, `dispatchTelegramMessageWithGate`, `createAuthoritativeHttpTelegramTransport`).
- Refactored `deliverPending`, `deliverOutboxWithTransport`, `createHttpTelegramTransport`, and `handleOwnerTelegramCommand` to route `100%` of Telegram deliveries through `dispatchTelegramMessageWithGate`.
- Changed missing-record fallback in `telegram-pipeline.ts` and `dashboard.controller.ts` to fail-closed (`paused = true`).
- Enforced by architecture test in `apps/worker/src/telegram-security.spec.ts`: `api.telegram.org` appears ONLY in `apps/worker/src/telegram-gate.ts` across all non-test files in `apps/` and `packages/`.
