# Staging vs Production Environment Diff (Variable Names Only)

Zero secret values are recorded in this document.

| Variable Name | Staging (`.env.staging`) | Production (`.env`) | Notes |
|---|---|---|---|
| `API_PORT` | `4401` (host mapped) | `4400` (host mapped) | Isolated ports |
| `POSTGRES_DB` / `DATABASE_URL` | `signal_engine_staging` | `signal_engine` | Separate volumes/networks |
| `CRYPTO_SYMBOLS` | 19 enabled symbols (no `TONUSDT`) | 19 enabled symbols (no `TONUSDT`) | Aligned in Phase 1 |
| `FOREX_SYMBOLS` | `EUR_USD,GBP_USD` | Out of scope | Left as-is |
| `STAGGER_TICKS` | `true` (compose default) | Not set | Added in Phase 1 A4 |
| `TELEGRAM_BOT_TOKEN` | Unset (`len=0`) | Set (`len=46`) | Separate staging bot required |
| `TELEGRAM_CHAT_ID` | Unset (`len=0`) | Unset (`len=0`) | Owner chat ID required |
| `AI_DAILY_COST_CAP_USD` | Default `$1.00` in code | Default `$1.00` in code | Hard daily DeepSeek spend cap |
