# 19. Audit F: Effective Runtime Safety Verification

## Multi-Layer Resolution (Code Defaults vs. Env vs. DB vs. Runtime Containers)

| Invariant | Code Default / Type | Environment (`signal-engine-staging-api` / `worker-notifications` / shell) | Database (`signal_engine_staging`) | Effective Runtime State | Status |
|---|---|---|---|---|---|
| `tradingExecution` | Literal `false` in `nextgen-signal-portfolio-intel.ts`, `nextgen-strategy-intelligence.ts`, `dashboard.controller.ts` | `TRADING_EXECUTION` unset | No execution config table | `false` (no execution pathway in code) | PASS |
| `autoPromotionAllowed` | Literal `false` in `nextgen-continuous-validation.ts` | `AUTO_PROMOTION` unset | — | `false` | PASS |
| `autoRetrainAllowed` | Literal `false` in `nextgen-continuous-validation.ts` | `AUTO_RETRAIN` unset | — | `false` | PASS |
| `EXP-08` | — | — | `RUNNING`, `b62f70677f206c08` | Active hourly cron `2 * * * *` | PASS |
| `EXP-09` | — | — | `RUNNING`, `f97254aabcaeb0b8` | Active 4h cron `2 */4 * * *` | PASS |
| `EXP-10` | Fail-closed `EXP10_ENABLED_NOT_TRUE` guard | `EXP10_ENABLED` unset in shell & staging containers | `OWNER_APPROVED`, `started_at=NULL`, `6c454019d7daddf2` | NOT RUNNING (`0` cron entries) | PASS |
| `strategy_configs` | — | — | `6/6` `enabled=false, approved=false` | All disabled | PASS |
| `strategy_evaluation_registry` | — | — | `6/6` `enabled=false, approved=false` | All disabled | PASS |
| `event_strategy_configs` | — | — | `3/3` `enabled=false` | All disabled | PASS |
| `TONUSDT` | — | — | `instruments`: `enabled=false, available=false` | Disabled & unavailable | PASS |
| `telegram_signal_delivery` | `intelligence-worker.ts` gates dispatch on `input.authorized` | `TELEGRAM_BOT_TOKEN` & `TELEGRAM_CHAT_ID` set in staging notification worker | `bot_runtime_state`: `key=telegram_signal_delivery, paused=false` | **Clarification**: `bot_runtime_state.paused` is `false` (not `paused=true` as prior reports misread `\|f\|`), while live strategy signal dispatch remains blocked by `0` enabled strategies & `telegram_dispatch_not_authorized` | PASS (with documented clarification) |
