# Separate Production Telegram Bot Setup Plan

1. **Create a dedicated production bot** via `@BotFather` (never reuse the staging bot token in production, and never reuse the production bot token in staging).
2. **Configure environment variables** in production `.env` (server-side only, `chmod 600`):
   - `TELEGRAM_BOT_TOKEN=<production_bot_token>`
   - `TELEGRAM_CHAT_ID=<owner_numeric_chat_id>`
3. **Verify owner-only allow-list**: `handleOwnerTelegramCommand` silently ignores any chat ID not matching `TELEGRAM_CHAT_ID`.
4. **Initial verification**: Send one `[TEST / SYNTHETIC]` message via `enqueuePrivateTestNotification`, confirm `delivered` status in `notification_deliveries` and `telegram_message_id` recorded, and verify `/status` returns `tradingExecution: false`.
