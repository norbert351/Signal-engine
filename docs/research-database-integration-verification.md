# Research Database Integration Verification

**Date:** 2026-11-19  
**Branch:** `feat/research-integrity-audit` (starting commit `84b4652`)  
**Target Test Database:** `se-pg-test` (`postgres:16-alpine`, `127.0.0.1:15532`, database `signal_test`, user `test`)

---

## 1. Executive Summary

- All **13 database integration tests** in [system-repository.spec.ts](file:///home/deploy/Signal-engine/packages/database/src/system-repository.spec.ts) were previously skipped during standard test runs because `TEST_DATABASE_URL` was unset.
- Running the suite against the isolated `se-pg-test` container (`TEST_DATABASE_URL="postgres://test:test@127.0.0.1:15532/signal_test"`) executed all **13 tests** cleanly with **13/13 passing** in `8.22s` (total Vitest duration `10.32s`).
- All **13 SQL migrations** (`0001_initial.sql` through `0013_research_validation_framework.sql`) applied cleanly, creating 53 schema objects.
- Safety guard verified: `system-repository.spec.ts` skips execution unless `TEST_DATABASE_URL` is set and its URL pathname matches `/test/i`, preventing accidental connection to production (`signal_engine`) or staging (`signal_engine_staging`).

---

## 2. Inspection of Existing Database Test Configuration

### Why the 13 Tests Were Skipped

In [system-repository.spec.ts](file:///home/deploy/Signal-engine/packages/database/src/system-repository.spec.ts#L5-L7):

```ts
const testUrl = process.env.TEST_DATABASE_URL;
const enabled = Boolean(testUrl) && /test/i.test(new URL(testUrl!).pathname);
const suite = describe.skipIf(!enabled);
```

When running `pnpm test` or `pnpm --filter @signal-engine/database test` without `TEST_DATABASE_URL`:
- `enabled` evaluates to `false`.
- Vitest reports `Test Files 1 skipped (1)` and `Tests 13 skipped (13)`.

### Existing Helper Script Gap

The existing script [test-db-integration.sh](file:///home/deploy/Signal-engine/scripts/test-db-integration.sh) had two operational issues for local/staging verification:
1. It executed `docker compose exec -T postgres psql ...` against the compose `postgres` service rather than the dedicated isolated `se-pg-test` container (`0.0.0.0:15532->5432/tcp`).
2. It hardcoded an exact `.pnpm/vitest@3.2.7_@types+node@22.20.5_tsx@4.23.15/...` path inside the `api` container.

---

## 3. Isolated Test Database Configuration & Execution

The dedicated `se-pg-test` container (`postgres:16-alpine`, port binding `0.0.0.0:15532->5432/tcp` left unmodified) was inspected and verified:
- `POSTGRES_USER=test`
- `POSTGRES_DB=signal_test`
- `POSTGRES_PASSWORD=test`

Command executed:
```bash
TEST_DATABASE_URL="postgres://test:test@127.0.0.1:15532/signal_test" pnpm --filter @signal-engine/database test
```

### Test Results (13/13 Passed)

| # | Test Case | Duration | Verified Behavior |
|---|---|---:|---|
| 1 | `keeps instruments disabled when the provider reports them unavailable` | 74ms | `ensureInstrument` availability & disabled-preservation constraint |
| 2 | `persists normalized candles and maps lifecycle timestamp columns` | 47ms | `persistNormalizedCandles`, `ingestedAt` timestamp mapping |
| 3 | `seeds the twelve_data forex universe and persists null-volume forex candles` | 16ms | Migration `0010` seed (`EUR_JPY`, `EUR_USD`, `GBP_USD`, `USD_JPY`, `XAU_USD`), null volume |
| 4 | `creates versioned strategy configs with parameter hashes` | 32ms | `createStrategyVersion` incrementing version, SHA-256 `parameterHash`, `approved=false`, `enabled=false` |
| 5 | `blocks activation and approval until a sufficiently sampled backtest exists` | 81ms | `setStrategyApproval` & `setStrategyEnabled` gating on sample size & approval |
| 6 | `deduplicates and reopens alerts with notification cycles` | 35ms | `upsertAlert` / `resolveAlert` deduplication & reopen count reset |
| 7 | `records component health` | 11ms | `recordHealth` / `listHealth` persistence |
| 8 | `claims, resets, and reclaims stale running backfill jobs` | 56ms | `requestBackfill`, `claimBackfillRequests`, stale (>15m) reclaim, `resetBackfill` |
| 9 | `claims queued backtests once and only finishes with the active claim token` | 215ms | Concurrent `claimQueuedBacktests` (`FOR UPDATE SKIP LOCKED`), claim token (`startedAt`) enforcement, explicit cost validation |
| 10 | `reclaims stale running backtests without letting the old worker finish them` | 183ms | Stale (>30m) backtest reclaim & old-worker fence |
| 11 | `deduplicates notification outbox entries and recovers interrupted sending notifications` | 332ms | `enqueueNotification` dedupe & 5m lease recovery |
| 12 | `reports backtest operational summary and database volume metrics` | 100ms | `backtestOperationalSummary` & `databaseVolumeSummary` |
| 13 | `persists news articles, extracted events, global events, AI runs, event signals, outcomes, and intelligence reports while keeping all strategies disabled` | 2459ms | Full intelligence/event schema (`0011`), `TONUSDT` disabled/unavailable, event revision audit trail, idempotent evidence replacement |

---

## 4. Verification of Migrations, Transactions, Constraints & Safety

1. **Migrations (`packages/database/drizzle/`):**
   - `beforeAll` drops and recreates the `public` schema in `signal_test` and executes all 13 SQL files (`0001_initial.sql` .. `0013_research_validation_framework.sql`) in sorted order.
   - Notice output confirmed 53 database objects (tables + `pgcrypto` extension) created cleanly.
2. **Transactions & Concurrency:**
   - `claimQueuedBacktests` uses `db.transaction` with `.for("update", { skipLocked: true })`; verified via `Promise.all` concurrent calls in test #9.
   - `finishBacktest` and `updateBacktestProgress` enforce optimistic fencing via `claimedStartedAt`.
3. **Production / Staging Isolation:**
   - Production DB (`signal_engine`) and staging DB (`signal_engine_staging`) do not contain `test` in their URL pathname, so `/test/i.test(new URL(testUrl!).pathname)` blocks accidental execution.
   - `beforeAll` overrides `process.env.DATABASE_URL = testUrl` prior to dynamically importing `./index.js`.
   - Note: `new URL(testUrl!)` assumes `testUrl` is a valid URL; if a malformed string is passed, Vitest fails fast in module evaluation before any DB connection is opened.
4. **Coverage Gap Identified:**
   - [research-repository.ts](file:///home/deploy/Signal-engine/packages/database/src/research-repository.ts) (added in migration `0013`) is exported from [index.ts](file:///home/deploy/Signal-engine/packages/database/src/index.ts#L20) and covered by mocked unit tests in [research.controller.spec.ts](file:///home/deploy/Signal-engine/apps/api/src/research.controller.spec.ts), but does not yet have dedicated live-DB integration tests in `system-repository.spec.ts`.

---

## 5. Workspace Unit Tests Summary

Running `pnpm test` across all 5 TypeScript packages (with `TEST_DATABASE_URL` unset for the DB integration suite):
- `@signal-engine/core`: 8 test files passed.
- `@signal-engine/market-data`: passed.
- `@signal-engine/api`: passed.
- `@signal-engine/worker`: 3 test files, 35 tests passed.
- `@signal-engine/database`: 13/13 integration tests passed when run with `TEST_DATABASE_URL="postgres://test:test@127.0.0.1:15532/signal_test"`.
