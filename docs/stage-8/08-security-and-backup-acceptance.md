# 08 — Security and Backup Acceptance (Phase I)

**Date (UTC):** `2026-11-27T23:39Z`

---

## 1. Security Controls Verified

- **`RateLimitGuard` (`apps/api/src/rate-limit.guard.ts`):** Ignores `x-forwarded-for` unless `TRUST_PROXY=true` (verified by unit test in `operational-security.spec.ts`).
- **Auth & CORS:** `AdminGuard` and `DashboardGuard` use SHA-256 + `timingSafeEqual` (>= 16-char secret). CORS `allowedHeaders` includes `content-type`, `x-admin-api-key`, `x-dashboard-token`, `authorization`.
- **Telegram HTML Escaping:** `enqueuePrivateTestNotification` (`apps/worker/src/telegram.ts`) escapes `&`, `<`, `>`.
- **Secret Redaction:** `SafeExceptionFilter`, `redactSensitiveText`, and `redactAuditText` scrub API keys, DB URLs, and Telegram tokens (`operational-security.spec.ts` 7/7 passed).
- **Database & Redis Access:** Internal Docker networks (`expose: ["5432"]`, `expose: ["6379"]`) without public host bindings on prod/staging; `se-pg-test` isolated on `15532`.

---

## 2. Isolated Backup and Restore Drill Results

Executed `scripts/test-backup-restore-drill.sh` inside `postgres:16-alpine` against `se-pg-test` (`127.0.0.1:15532`):
- **Command:** `DRILL_ADMIN_DATABASE_URL="postgresql://test:test@127.0.0.1:15532/postgres" bash scripts/test-backup-restore-drill.sh`
- **Safety Guards Verified:** Rejected missing `CONFIRM_RESTORE=yes` and corrupted `.sql.gz` archive.
- **Outcome:** **`DRILL_SUCCESS backup_ms=2 restore_ms=7 bytes=28609 counts=20|24|6|0|2|1|1`**
  - `20` migrations applied cleanly
  - `24` enabled instruments (`TONUSDT` disabled)
  - `6` strategies (`0` enabled/approved)
  - `2` seeded candles, `1` backtest run, `1` health row restored identically.
