# Signal Engine — Private Telegram Delivery Acceptance & Production Safety Audit Report

**Classification:** **`PRIVATE TELEGRAM ACCEPTANCE PASSED`**

## 1. Git Branch & Exact HEAD
- Branch: `feat/signal-engine-product-completion`
- Pre-test HEAD: `9da34375c649e0cd78599376c3236de5928f6c7e`
- Live private delivery acceptance baseline HEAD: `50a59ee712d37b0dc36cf5db42da1fb7d5eb2587`

## 2. Deployed Staging Worker Image & Health
- Rebuilt `signal-engine-staging-worker:local` from `/home/deploy/Signal-engine` using `/home/deploy/Signal-engine-staging/Dockerfile.worker.staging`.
- Updated `worker-notifications` in `/home/deploy/Signal-engine-staging/docker-compose.staging.yml` to pass `TELEGRAM_BOT_TOKEN` and `TELEGRAM_TEST_CHAT_ID` (keeping `TELEGRAM_CHAT_IDS=""` and `TELEGRAM_DELIVERY_ENABLED` unset).
- Recreated **only** `signal-engine-staging-worker-notifications`: `Up` (`healthy`), `WORKER_IMAGE_HAS_REDIS_GATE=true`, `WORKER_IMAGE_HAS_REDIS_PIPE=true`, `CONTAINER_TELEGRAM_BOT_TOKEN=SET`, `CONTAINER_TELEGRAM_TEST_CHAT_ID=SET`, `CONTAINER_TELEGRAM_DELIVERY_ENABLED=UNSET`. All 5 sibling workers (`ingestion`, `scanner`, `paper`, `backtests`, `monitor`), `postgres`, `redis`, and `api` remained untouched.

## 3. Telegram Connectivity Result
- Verified Bot API HTTPS connectivity & authentication via `getMe` from both host and inside `signal-engine-staging-worker-notifications`:
  - `{"ok":true,"id":9144464759,"is_bot":true,"username":"signalengineOS_bot","can_join_groups":true}` (bot token never printed).

## 4. Private Test Destination Verification
- `TELEGRAM_TEST_CHAT_ID` is configured in `/home/deploy/Signal-engine-staging/.env.staging` (`0600`) and loaded inside `signal-engine-staging-worker-notifications` (`CONTAINER_TELEGRAM_TEST_CHAT_ID=SET`, numeric ID redacted).
- Verified `DISTINCT_FROM_TELEGRAM_CHAT_ID=True`; `TELEGRAM_CHAT_ID` was **not** used as a fallback.
- Verified Bot API `getChat` access to the configured private supergroup from inside `signal-engine-staging-worker-notifications`:
  - `{"ok":true,"type":"supergroup","title":"ZÙBBY-Crypt and safe research","permissions":{"can_send_messages":true,...}}`

## 5. Synthetic Message Delivery Result
- **Live Telegram `sendMessage`:** **Passed.**
  - Signal ID: `priv-accept-1796168285810` (`SYNTHETIC-TEST`, `LONG`, `1h`, `Entry=100.00`, `SL=90.00`, `TP1=120.00`, clearly labelled `PRIVATE TEST - NOT A LIVE TRADING SIGNAL`).
  - Default production gate check blocked delivery before scoped test authorization (`delivered: 0`).
  - Delivered once to `TELEGRAM_TEST_CHAT_ID` via `createHttpTelegramTransport` using scoped test authorization.
- **Controlled E2E Outbox & Synthetic Pipeline (`apps/worker/src/telegram-pipeline.spec.ts` against `se-pg-test`):** **Passed**.

## 6. Telegram Message ID & Delivery Record Reference
- **Live staging `signal_output_records` & `notification_deliveries`:**
  - `signal_id`: `priv-accept-1796168285810`
  - `notification_deliveries.id`: `bc531271-2d4d-4b05-b4ca-87b6ec2bf110` (`event_type: SYNTHETIC_TEST_SIGNAL`, `status: delivered`, `provider_message_id: "30"`, `delivered_at: 2026-12-01 23:38:08.909+00`, `attempts: 1`).

## 7. Lifecycle Reply Verification & Idempotency
- **Live Telegram `TP1_HIT` reply:** **Passed.**
  - Enqueued `TP1_HIT` (`realizedNetR: 2.0`, `price: 120.0`, labelled `PRIVATE TEST - NOT A LIVE TRADING SIGNAL`) via `recordAndEnqueueLifecycleUpdate`.
  - Default production gate blocked delivery (`delivered: 0, blocked: 1, checked: 1`).
  - Delivered via `deliverOutboxWithTransport` (`lifecycleDelivered: 1`) to `TELEGRAM_TEST_CHAT_ID`.
  - Persisted `notification_deliveries.id`: `cb504573-6dcb-4f43-9efa-29da62fa9389` (`event_type: LIFECYCLE_TP1_HIT`, `status: delivered`, `provider_message_id: "31"`, `reply_to_message_id: "30"`, `delivered_at: 2026-12-01 23:39:21.011+00`, `attempts: 1`).
- **Duplicate prevention:** Re-running `deliverOutboxWithTransport` for the same signal/event delivered `0` (`checked: 0`, `delivered: 0`), and `notification_deliveries` retained exactly 2 rows (`attempts: 1` on both).
- **Controlled E2E lifecycle reply (`telegram-pipeline.spec.ts`):** **Passed** (`replyToMessageId: "772"`).

## 8. Retry & Failure Recovery Results
- **HTTP 429 rate limiting & transient failure (`telegram-pipeline.spec.ts`, `operational.spec.ts`):** Verified `Retry-After` / bounded exponential backoff, retryable `pending` state, dead-lettering on permanent `403`, and zero duplicate logical signals.

## 9. Worker Restart Verification
- Executed `docker compose --env-file .env.staging -f docker-compose.staging.yml restart worker-notifications` and waited for healthcheck (`Healthy`, `34.8s`). No sibling workers restarted.
- Post-restart `signal_engine_staging` verification confirmed `notification_deliveries` for `priv-accept-1796168285810` still has exactly 2 rows (`bc531271-2d4d-4b05-b4ca-87b6ec2bf110` with `provider_message_id: "30"` and `cb504573-6dcb-4f43-9efa-29da62fa9389` with `provider_message_id: "31"`, `reply_to_message_id: "30"`), both with `attempts = 1` and zero duplicate deliveries.

## 10. Admin Command Security Results
- Verified in `telegram-security.spec.ts` (`20/20`) and `telegram-pipeline.spec.ts` (`2/2`):
  - Authorized owner/admin (`TELEGRAM_ADMIN_IDS` / `TELEGRAM_CHAT_ID`) can run `/status`, `/signals`, `/performance`, `/experiments` (`EXP-08`/`09`/`10` hashes + `Live: NOT_QUALIFIED`), `/strategies`, `/stats`, `/health`, `/help`, `/pause`.
  - Non-admin users are silently ignored (`{ handled: false, ignored: true }`).
  - `/resume` is denied when `TELEGRAM_DELIVERY_ENABLED` is not `"true"`.

## 11. Signal Publication Gate Results
- Verified across `packages/core/src/e2e-pipeline.spec.ts` (`3/3`), `telegram-security.spec.ts` (`20/20`), and `telegram-pipeline.spec.ts` (`2/2`):
  - Approved/valid synthetic signal allowed in test context; rejected signals, retired strategies, insufficient-evidence strategies, research-only strategies, stale data, incomplete candles, invalid entry/SL/risk, duplicates, global DB pause, missing Redis auth, missing Telegram env auth, and persistence failures are all **blocked**.

## 12. Redis Authorization Failure Tests
- Verified live inside `signal-engine-staging-worker-notifications`:
  - `LIVE_REDIS_AUTH_OK= true` against `signal-engine-staging-redis`.
  - `OFFLINE_REDIS_FAIL_CLOSED= Connection is closed.` immediately after `connection.quit()` (no hang).
- Verified in `telegram-security.spec.ts`: missing `readRedisAuthorization` (`REDIS_AUTH_UNAVAILABLE`), throwing Redis auth (`REDIS_AUTH_UNAVAILABLE`), and `false` (`REDIS_AUTH_DENIED`) all block dispatch.

## 13. Experiment Protection Results
Verified directly in `signal_engine_staging`:
- `EXP-08-FORWARD-SHADOW-V1 | RUNNING | b62f70677f206c08`
- `EXP-09-HTF-A2-BFG-SHADOW-V1 | RUNNING | f97254aabcaeb0b8`
- `EXP-10-SWING-1D-DONCHIAN-SHADOW-V1 | RUNNING | 6c454019d7daddf2`
- `bot_runtime_state.telegram_signal_delivery.paused = t`
- `TELEGRAM_DELIVERY_ENABLED=UNSET`
- `TONUSDT | enabled = f | available = f`
- `tradingExecution = false`; zero strategies approved for live delivery.

## 14. Final Security Audit Findings
- All Critical and High findings resolved (`telegram-gate.ts` mandatory Redis auth, `readRedisTelegramAuthorization` fail-fast + 2s timeout, `worker-notifications` image rebuilt with latest code).
- Non-blocking Low observations: `deliverPending` vs `deliverOutboxWithTransport` dead-letter table divergence (`telegram.ts:226`); `/pause`/`/resume` do not mirror the pause flag to Redis (DB pause still blocks all dispatches).

## 15. Remaining Blockers
- **Private Telegram Acceptance:** **None.** Both the synthetic private test signal (`provider_message_id: "30"`) and the `TP1_HIT` lifecycle reply (`provider_message_id: "31"`, `reply_to_message_id: "30"`) were delivered, persisted, deduplicated, and verified across a `worker-notifications` restart.
- Public automated signal publishing remains paused (`bot_runtime_state.telegram_signal_delivery.paused = true`, `TELEGRAM_DELIVERY_ENABLED` unset) and requires separate explicit owner authorization.

## 16. Exact Test Counts & Commands
- `pnpm --filter @signal-engine/core test`: **38 files, 204/204 passed**
- `pnpm --filter @signal-engine/api test`: **7 files, 43/43 passed**
- `DATABASE_URL=postgresql://test:test@127.0.0.1:15532/signal_test pnpm --filter @signal-engine/worker test`: **10 files, 79/79 passed**
- `python3 -m unittest discover -s tests -p "test_*.py"`: **26/26 passed**
- `MONITORING_DATABASE_URL=postgresql://test:test@127.0.0.1:15532/signal_test node --test scripts/experiment_monitoring_runner.test.mjs`: **6/6 passed**
