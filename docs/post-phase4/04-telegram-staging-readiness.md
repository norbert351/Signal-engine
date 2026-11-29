# 04 — Staging Telegram Readiness & Configuration Procedure

**Status:** **READY** — Dry-run & mock-transport verified (`7/7` worker integration assertions + `3/3` core unit tests), AND live staging delivery confirmed (`@signalengineOS_bot`, `chatId: 5447596221`, `messageId: 4`, owner receipt confirmed).

---

## 1. Current Environment State (Values Never Printed)
- `/home/deploy/Signal-engine-staging/.env.staging`:
  - `TELEGRAM_BOT_TOKEN`: `set=True` (`@signalengineOS_bot`, value redacted)
  - `TELEGRAM_CHAT_ID`: `set=True` (`5447596221`)
- `/home/deploy/Signal-engine/.env` (production env, untouched): `TELEGRAM_BOT_TOKEN` is set (`len=46`); `TELEGRAM_CHAT_ID` is unset. **Never reuse the production bot token in staging.**

---

## 2. Safe Staging Configuration Procedure (For Owner)
1. Create a **separate staging bot** with `@BotFather` (e.g., `@SignalEngineStagingBot`).
2. Obtain your numeric owner chat ID (e.g., via `@userinfobot` or `getUpdates` after messaging the staging bot).
3. Add both variables directly to `/home/deploy/Signal-engine-staging/.env.staging` (`chmod 600`):
   ```env
   TELEGRAM_BOT_TOKEN=<staging_bot_token>
   TELEGRAM_CHAT_ID=<owner_numeric_chat_id>
   ```
4. Recreate **only** `signal-engine-staging-worker-notifications` and `signal-engine-staging-api` so they pick up the new environment:
   ```bash
   docker compose -f /home/deploy/Signal-engine-staging/docker-compose.staging.yml --env-file /home/deploy/Signal-engine-staging/.env.staging up -d --no-build --force-recreate worker-notifications api
   ```
5. Confirm authorization before sending **one** `[TEST / SYNTHETIC]` message to `TELEGRAM_CHAT_ID`.

---

## 3. Verified Mock/Dry-Run Capabilities
- **Owner-only allow-list:** `handleOwnerTelegramCommand` silently ignores any `chatId !== TELEGRAM_CHAT_ID`.
- **HTML escaping & AI level guard:** `escapeTelegramHtml` + `validateAiContextNote` drop any AI text with mismatched price levels.
- **Transactional outbox & idempotency:** `signal_output_records` + `notification_deliveries` commit atomically; duplicate `eventKey` is ignored.
- **429 `retry_after` & dead-lettering:** Transient `429` honours `retry_after`; permanent `400/403` or `>= 8` failures move to `notification_dead_letters` + `system_alerts`.
- **Lifecycle threaded replies:** `replyToMessageId` links `ENTRY_TRIGGERED`, `TP1/2/3_HIT`, `STOPPED_OUT`, etc. to the original signal message.
