# Research Database Integration Verification Report

**Date:** 2026-11-19  
**Branch:** `feat/research-integrity-audit` (from `84b4652`)  
**Scope:** Stage 1 — Database Integration Tests (`@signal-engine/database`)

---

## 1. Executive Summary

All **13 database integration tests** in `packages/database/src/system-repository.spec.ts` were previously skipped in default test runs because `TEST_DATABASE_URL` was unset. After pointing `TEST_DATABASE_URL` at the dedicated isolated PostgreSQL test container (`se-pg-test` on `127.0.0.1:15532`, database `signal_test`), **13/13 tests passed** (0 failed, 0 skipped) in `11.12s` (total Vitest duration `13.64s`), creating and verifying all **52 tables** across migrations `0001` through `0013`.

No production (`signal-engine-postgres-1`) or staging (`signal-engine-staging-postgres`) databases were touched or modified, and `se-pg-test` port binding (`0.0.0.0:15532->5432/tcp`) was left unchanged.

---

## 2. Why the 13 Integration Tests Were Skipped

In `packages/database/src/system-repository.spec.ts` (lines 5–7):

```ts
const testUrl = process.env.TEST_DATABASE_URL;
const enabled = Boolean(testUrl) && /test/i.test(new URL(testUrl!).pathname);
const suite = describe.skipIf(!enabled);
```

1. **Default environment (`pnpm test`)**: `TEST_DATABASE_URL` is not defined in `.env` or `.env.example`, so `enabled` evaluates to `false` and Vitest skips all 13 `it(...)` cases in `system-repository.spec.ts`.
2. **Safety guard against production/staging**: Even if `TEST_DATABASE_URL` were set, `/test/i.test(new URL(testUrl!).pathname)` requires the database name in the URL path to contain `test` (case-insensitive). Standard database names (`signal_engine` in production, `signal_engine_staging` in staging) fail this regex and cause the suite to skip rather than execute `DROP SCHEMA IF EXISTS public CASCADE`.

---

## 3. Isolated Test Database Configuration

We verified the dedicated isolated test container `se-pg-test` (`postgres:16-alpine`):

- **Container:** `se-pg-test`
- **Port Binding:** `0.0.0.0:15532->5432/tcp` (preserved untouched)
- **Environment:** `POSTGRES_USER=test`, `POSTGRES_PASSWORD=test`, `POSTGRES_DB=signal_test`
- **Connection String:** `postgres://test:test@127.0.0.1:15532/signal_test`

### Isolation & Production/Staging Protection Verification

1. **URL Path Guard:** `new URL("postgres://test:test@127.0.0.1:15532/signal_test").pathname` is `"/signal_test"`, matching `/test/i`.
2. **Runtime `DATABASE_URL` Override:** In `beforeAll` (`system-repository.spec.ts:22`), `process.env.DATABASE_URL = testUrl` is assigned **before** dynamically importing `./index.js` and all repository modules (`system-repository.js`, `admin-repository.js`, `backtest-repository.js`, `ingestion-repository.js`, `scanner-repository.js`, `intelligence-repository.js`). Thus `packages/database/src/index.ts` (`postgres(process.env.DATABASE_URL)`) connects exclusively to `se-pg-test` and cannot fall back to `.env`.
3. **Network & Container Separation:** `se-pg-test` is a standalone container separate from `signal-engine-postgres-1` (production) and `signal-engine-staging-postgres` (staging).
4. **Teardown:** `afterAll` (`system-repository.spec.ts:43-46`) closes both the Drizzle `sql` pool and the migration `client` pool with `{ timeout: 5 }`.

---

## 4. Test Execution & Results

### Baseline Run (without `TEST_DATABASE_URL`)
```bash
pnpm --filter @signal-engine/database test
```
Result: `Test Files 1 skipped (1) | Tests 13 skipped (13) | Duration 7.56s`.

### Isolated Test DB Run (`se-pg-test`)
```bash
TEST_DATABASE_URL="postgres://test:test@127.0.0.1:15532/signal_test" pnpm --filter @signal-engine/database test
```

Result: **13 passed (13)**, `Test Files 1 passed (1)`, `Duration 13.64s`:

| # | Test Case (`system-repository.spec.ts`) | Duration | Verified Behavior |
|---|---|---|---|
| 1 | `keeps instruments disabled when the provider reports them unavailable` | 326 ms | `ensureInstrument` preserves `enabled=false` when previously unavailable |
| 2 | `persists normalized candles and maps lifecycle timestamp columns` | 94 ms | `persistNormalizedCandles` + `ingestedAt` Date mapping + `signal_events` query |
| 3 | `seeds the twelve_data forex universe and persists null-volume forex candles` | 51 ms | Seeded forex universe (`EUR_JPY`, `EUR_USD`, `GBP_USD`, `USD_JPY`, `XAU_USD`) + null `volume` |
| 4 | `creates versioned strategy configs with parameter hashes` | 136 ms | Monotonic `version` (`1`, `2`), `approved=false`, `enabled=false`, SHA-256 `parameterHash` |
| 5 | `blocks activation and approval until a sufficiently sampled backtest exists` | 357 ms | `setStrategyEnabled` blocked until approved; `setStrategyApproval` blocked until sample thresholds met |
| 6 | `deduplicates and reopens alerts with notification cycles` | 65 ms | `upsertAlert` dedupe count, `resolveAlert`, reopen resets count to `1` |
| 7 | `records component health` | 21 ms | `recordHealth` + `listHealth` JSONB details |
| 8 | `claims, resets, and reclaims stale running backfill jobs` | 95 ms | `claimBackfillRequests`, stale `>15m` reclaim preserving `cursorTime`, `resetBackfill` |
| 9 | `claims queued backtests once and only finishes with the active claim token` | 284 ms | Concurrent `claimQueuedBacktests` atomicity, `startedAt` claim token enforcement, explicit cost guard, legacy flag |
| 10 | `reclaims stale running backtests without letting the old worker finish them` | 203 ms | Stale `>30m` reclaim updates `startedAt` token and rejects stale worker completion |
| 11 | `deduplicates notification outbox entries and recovers interrupted sending notifications` | 124 ms | `enqueueNotification` dedupe + `getDueNotifications` 5-minute lease recovery |
| 12 | `reports backtest operational summary and database volume metrics` | 192 ms | `backtestOperationalSummary` + `databaseVolumeSummary` |
| 13 | `persists news articles, extracted events, global events, AI runs, event signals, outcomes, and intelligence reports while keeping all strategies disabled` | 1588 ms | Migrations `0001`–`0013`, `TONUSDT` disabled/unavailable invariant, event strategies disabled/unapproved, event revision audit (`event_updates`), idempotent `intelligence_evidence` replacement |

---

## 5. Migrations, Schema, Transactions, and Cleanup Verification

Post-run inspection of `se-pg-test`:

```bash
docker exec se-pg-test psql -U test -d signal_test -c "\dt"
```

- **52 tables** created cleanly across `0001_initial.sql` through `0013_research_validation_framework.sql` (including `research_hypotheses`, `research_validation_runs`, `research_promotion_decisions`, `agent_evaluation_runs`, `trading_knowledge_*`, `backtest_runs`, `market_candles`, `instruments`, `strategy_configs`).
- **Observed Schema & Migration Nuance:** `system-repository.spec.ts` drops and recreates `public` (`DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public;`) and executes all `.sql` files in `packages/database/drizzle/` directly via `client.unsafe(...)` rather than calling `packages/database/src/migrate.ts` (which tracks applied files in `schema_migrations` inside `client.begin(...)` transactions). As a result, `schema_migrations` exists (from `0001_initial.sql`) but is empty after the Vitest run.
- **Additional Constraint Verification (during Stage 2 isolated test):** Calling `createStrategyVersion` twice with identical parameters (`ctb-sr-pin-engulf`) raised `Error: Identical parameters already exist as version 1`, confirming parameter-hash uniqueness enforcement.

---

## 6. Failures & Fixes Summary

- **Failures during test execution:** `0` failures once `TEST_DATABASE_URL` was supplied pointing to `se-pg-test`.
- **Root cause of prior skipped status:** Missing `TEST_DATABASE_URL` environment variable in default `pnpm test` runs.
- **Code changes required:** None to `system-repository.spec.ts` or database repositories; the existing isolation guard (`/test/i`) and `se-pg-test` container worked as designed.
