# 03. Dispatch Path Inventory

Total paths inventoried in `research/final_telegram_runtime_hardening/dispatch_inventory.json`: **`10` paths** (`3` delivery execution/command paths + `7` outbox enqueue producers).

1. `apps/worker/src/telegram.ts:deliverPending` (BullMQ `notification-delivery` worker) -> **Secured via `dispatchTelegramMessageWithGate`**
2. `apps/worker/src/telegram-pipeline.ts:deliverOutboxWithTransport` -> **Secured via `dispatchTelegramMessageWithGate`**
3. `apps/worker/src/telegram-pipeline.ts:handleOwnerTelegramCommand` -> **Secured via `dispatchTelegramMessageWithGate` + `/resume` gated on `TELEGRAM_DELIVERY_ENABLED=true`**
4–10. Outbox producers (`processSignalCandidateWithGates`, `recordAndEnqueueLifecycleUpdate`, `intelligence-worker.ts`, `paper-tracker.ts`, `monitoring.ts`, `ops-alerts.ts`, `enqueuePrivateTestNotification`) all insert into `notification_deliveries`, which can only be delivered by Path 1 or Path 2 at execution time.
