# Research Database Integration Verification (Stage 1)

**Date:** 2026-11-19  
**Branch:** `feat/research-integrity-audit` (from `84b4652`)  
**Scope:** `@signal-engine/database` integration test suite (`packages/database/src/system-repository.spec.ts`)

---

## 1. Existing Configuration & Why 13 Tests Were Skipped

In `packages/database/src/system-repository.spec.ts` (lines 5–7):

```ts
const testUrl = process.env.TEST_DATABASE_URL;
const enabled = Boolean(testUrl) && /test/i.test(new URL(testUrl!).pathname);
const suite = describe.skipIf(!enabled);
```

And in `packages/database/package.json`:

```json
"test": "vitest run --passWithNoTests"
```

When `pnpm test` or `pnpm --filter @signal-engine/database test` is invoked without `TEST_DATABASE_URL`, `enabled` evaluates to `false`, causing Vitest to skip all 13 integration tests and exit `0`. In CI (`.github/workflows/ci.yml`), `integration-checks` provisions a dedicated `postgres:16-alpine` service (`signal_test`) and sets `TEST_DATABASE_URL=postgresql://test:test@127.0.0.1:5432/signal_test`. Locally on the VPS, `TEST_DATABASE_URL` was not passed to `pnpm test`.

---

## 2. Isolated Test Database Configuration & Safety Controls

The existing isolated test container `se-pg-test` (`postgres:16.15`, bound to `0.0.0.0:15532->5432/tcp`, unmodified) was verified as the dedicated test target:

- **Container:** `se-pg-test`
- **User / Database:** `test` / `signal_test`
- **Connection URL:** `postgres://test:test@127.0.0.1:15532/signal_test`

### Production & Staging Isolation Guarantees

1. **Separate environment variable (`TEST_DATABASE_URL`):** The suite reads `process.env.TEST_DATABASE_URL`, never `DATABASE_URL` from `.env`.
2. **Database name guard (`/test/i`):** `enabled` requires `/test/i.test(new URL(testUrl!).pathname)`. Pointing `TEST_DATABASE_URL` at `signal_engine` (production) or `signal_engine_staging` (staging) causes the suite to skip before opening any connection or running `DROP SCHEMA`.
3. **Explicit override before module import:** Inside `beforeAll`, `process.env.DATABASE_URL = testUrl` is assigned prior to dynamically importing `./index.js`, ensuring `db` and `sql` bind exclusively to `TEST_DATABASE_URL`.
4. **Separate network/container:** `se-pg-test` is completely separate from `signal-engine-postgres-1` (production) and `signal-engine-staging-postgres` (staging).

---

## 3. Migration & Schema Verification

Running `db:migrate` against a clean `public` schema in `se-pg-test` applied all 13 SQL migrations (`0001_initial.sql` through `0013_research_validation_framework.sql`) in order and recorded them in `schema_migrations`:

```bash
docker exec se-pg-test psql -U test -d signal_test -c "DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public;"
DATABASE_URL="postgres://test:test@127.0.0.1:15532/signal_test" pnpm --filter @signal-engine/database db:migrate
```

- **First run:** Applied `0001_initial.sql` through `0013_research_validation_framework.sql` (all 53 objects created).
- **Second run (idempotency check):** Skipped all 13 already-applied migrations via `schema_migrations`.

---

## 4. Integration Test Execution Results (13/13 Passed)

Command executed:

```bash
TEST_DATABASE_URL="postgres://test:test@127.0.0.1:15532/signal_test" pnpm --filter @signal-engine/database test
```

Result: **1 test file passed, 13/13 tests passed** (duration `10.08s`, test execution `7570ms`):

| # | Test Case | Verified Behaviour | Result |
|---|-----------|--------------------|--------|
| 1 | `keeps instruments disabled when the provider reports them unavailable` | `ensureInstrument` preserves `enabled=false` when `available: false` even on subsequent `available: true` | PASS (110ms) |
| 2 | `persists normalized candles and maps lifecycle timestamp columns` | `persistNormalizedCandles` inserts OHLCV + `ingestedAt` timestamp; `signalEvents` queryable | PASS (47ms) |
| 3 | `seeds the twelve_data forex universe and persists null-volume forex candles` | Seeded `EUR_JPY`, `EUR_USD`, `GBP_USD`, `USD_JPY`, `XAU_USD`; `volume: null` allowed for forex | PASS (19ms) |
| 4 | `creates versioned strategy configs with parameter hashes` | `createStrategyVersion` increments version (`1` -> `2`), enforces `approved=false, enabled=false`, computes distinct SHA-256 `parameterHash` | PASS (21ms) |
| 5 | `blocks activation and approval until a sufficiently sampled backtest exists` | `setStrategyEnabled` rejects unapproved; `setStrategyApproval` rejects `< 30` overall / `< 15` OOS trades, succeeds at `40` overall / `20` OOS | PASS (91ms) |
| 6 | `deduplicates and reopens alerts with notification cycles` | `upsertAlert` increments `count` on active key, `resolveAlert` sets `resolvedAt`, subsequent alert reopens with `count=1` | PASS (42ms) |
| 7 | `records component health` | `recordHealth` + `listHealth` persist and retrieve status & JSON details | PASS (11ms) |
| 8 | `claims, resets, and reclaims stale running backfill jobs` | `claimBackfillRequests` transitions `requested` -> `running`; stale `>15m` job reclaimed preserving `cursorTime`; `resetBackfill` restores `start` | PASS (69ms) |
| 9 | `claims queued backtests once and only finishes with the active claim token` | Atomic `claimQueuedBacktests` prevents concurrent double-claim; wrong `startedAt` claim token rejected by `updateBacktestProgress` and `finishBacktest`; rejects empty cost assumptions; flags legacy unverified rows | PASS (199ms) |
| 10 | `reclaims stale running backtests without letting the old worker finish them` | `>30m` running backtest reclaimed with new `startedAt` token; old worker's `finishBacktest` returns `false` | PASS (89ms) |
| 11 | `deduplicates notification outbox entries and recovers interrupted sending notifications` | `enqueueNotification` deduplicates by `eventKey`; lease prevents concurrent claim; expired lease (`>5m`) reclaims | PASS (56ms) |
| 12 | `reports backtest operational summary and database volume metrics` | `backtestOperationalSummary` and `databaseVolumeSummary` return valid counts and DB metrics | PASS (38ms) |
| 13 | `persists news articles, extracted events, global events, AI runs, event signals, outcomes, and intelligence reports while keeping all strategies disabled` | Full event/intelligence pipeline persistence, `TONUSDT` remains `enabled=false, available=false`, all event strategies remain disabled/unapproved, idempotent `intelligence_evidence` replacement | PASS (370ms) |

---

## 5. Findings & Gaps Noted

1. **No test failures:** All 13 existing integration tests pass once `TEST_DATABASE_URL` is provided.
2. **Cleanup behaviour:** `beforeAll` resets the `public` schema cleanly (`DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public;`) and `afterAll` closes both `sql` and `client` pools (`end({ timeout: 5 })`).
3. **Coverage gap for `research-repository.ts`:** `system-repository.spec.ts` exercises `system`, `admin`, `backtests`, `ingestion`, `scanner`, and `intelligence` repositories, but does **not** directly import or test `packages/database/src/research-repository.ts` (`upsertResearchHypothesis`, `persistResearchValidationRun`, `persistPromotionDecision`, `persistAgentEvaluationRun`). Those tables are created by `0013_research_validation_framework.sql` and verified in staging via API, but adding dedicated integration tests for `research-repository.ts` is recommended in a follow-up.
