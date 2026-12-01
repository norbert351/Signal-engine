# 05. Effective Runtime Configuration

## Precedence Hierarchy (`runtime_configuration_audit.json`)

1. System shutdown (`isShuttingDown` -> deny)
2. Database `bot_runtime_state.telegram_signal_delivery.paused` (`paused !== false`, missing row, or DB error -> deny; **always overrides** lower-level env flags)
3. Environment `TELEGRAM_DELIVERY_ENABLED === "true"` (absent/invalid -> deny)
4. Authorized environment allowlist (`NODE_ENV`)
5. Runtime & optional Redis authorization (`authorized` + Redis check; fail-closed on error)
6. Bot config validity, category allowlist, staleness, deduplication, and secret-redaction check

## Verified Effective Values

- `tradingExecution`: `false` (TypeScript literal `false` in `packages/core` & `apps/api`; `TRADING_EXECUTION` unset)
- `autoPromotionAllowed`: `false` (TypeScript literal `false` in `nextgen-continuous-validation.ts`)
- `autoRetrainAllowed`: `false` (TypeScript literal `false` in `nextgen-continuous-validation.ts`)
- `telegram_signal_delivery`: `false` (`bot_runtime_state.paused = true` in `signal_engine_staging` AND `TELEGRAM_DELIVERY_ENABLED` unset in shell & staging containers)
