# 04 — Database Integration Test Report

Executed against the **isolated test database** (`se-pg-test` container, `127.0.0.1:15532`, database `signal_test`, user `test`):
- **Command:** `RUN_DB_INTEGRATION=1 TEST_DATABASE_URL="postgresql://test:***@127.0.0.1:15532/signal_test" pnpm --filter @signal-engine/database exec vitest run --pool=forks --poolOptions.forks.singleFork`
- **Isolation Confirmed:** Staging (`signal_engine_staging`) and production (`signal-engine-postgres-1`) were untouched; `system-repository.spec.ts` verified `/test/i` in the DB URL, dropped/recreated `public` schema in `signal_test`, and applied all `20` Drizzle SQL migrations (`0001`–`0020`).
- **Results:** **13 passed, 0 failed, 0 skipped** (`1/1` test file passed in `8.15s`).
