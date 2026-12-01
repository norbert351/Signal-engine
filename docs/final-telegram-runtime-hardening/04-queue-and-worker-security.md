# 04. Queue and Worker Security

- **Staging `notification_deliveries` count**: `0` rows.
- **Execution-time gate enforcement**: Both `deliverPending` and `deliverOutboxWithTransport` evaluate `evaluateTelegramDispatchAuthorization` at the exact moment of delivery, not only at enqueue time.
- **Blocked-job handling**: When blocked by global pause or missing authorization, neither `transport.sendMessage` nor `fetch` is invoked, `attempts` is NOT incremented, `status` remains `'pending'` (deferred `nextAttemptAt`), and `lastError` records `[gate_blocked] <reason>`.
- **Retry/Restart/Stale/Duplicate**: Worker restart re-reads `bot_runtime_state` from DB and `TELEGRAM_DELIVERY_ENABLED` from env (default deny); stale requests (`> 24h`) and duplicates (`alreadyDelivered`) are rejected (`queue_retry_audit.json`).
