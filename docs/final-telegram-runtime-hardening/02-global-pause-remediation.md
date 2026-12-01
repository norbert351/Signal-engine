# 02. Global Telegram Pause Remediation

## Pre-Mutation Verification

- **Target Database**: `signal_engine_staging` (isolated from production `signal-engine-postgres-1`)
- **Table & Key**: `bot_runtime_state` (`key = 'telegram_signal_delivery'`)
- **Before State**: `paused = false`, `updated_by = 'migration_0021'`, `updated_at = 2026-11-29 19:15:47.206132+00`

## Transaction Executed

```sql
BEGIN;
UPDATE bot_runtime_state
SET paused = true,
    updated_by = 'security:final_hardening',
    updated_at = NOW()
WHERE key = 'telegram_signal_delivery';
COMMIT;
```

## Post-Mutation Verification

- **After State**: `paused = true`, `updated_by = 'security:final_hardening'`, `updated_at = 2026-12-01 09:31:18.178328+00`
- **Rollback Description**: Only reversible by explicit owner action when `TELEGRAM_DELIVERY_ENABLED=true` is also configured.
- **Process Impact**: Zero protected processes restarted (`EXP-08` and `EXP-09` uninterrupted).
