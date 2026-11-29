# EXP-10 Implementation Plan (15 Ordered Workstreams)

**Target:** `EXP-10-SWING-1D-DONCHIAN-SHADOW-V1` (`NX-SWING-1D-DONCHIAN-TREND-V1` v1.0.0, hash `6c454019d7daddf2`)  
**Prerequisite:** Explicit owner authorization before executing any workstream below.  
**Protected State:** `EXP-08` (`b62f70677f206c08`), `EXP-09` (`f97254aabcaeb0b8`), `TONUSDT` (`false/false`), all `12` strategies `DISABLED`, `tradingExecution = false`.

---

## Recommended Implementation Order (Dependency Graph)

1. **Phase 1 (Schema & Core Contracts):** WS-02 -> WS-01 -> WS-07 -> WS-03 -> WS-04 -> WS-05 -> WS-06
2. **Phase 2 (Analytics, Runner & Recovery):** WS-08 -> WS-09 -> WS-12 -> WS-13
3. **Phase 3 (Observability & Verification):** WS-11 -> WS-10 -> WS-14
4. **Phase 4 (Controlled Registration & Owner Gate):** WS-15 (requires separate owner signoff at each step)

---

## Workstream Specifications

### WS-01: Experiment Registration & Lifecycle
- **Reuse:** `research_forward_experiments`, `research_forward_audit_logs`, `forward-shadow-repository.ts`.
- **Missing:** Explicit `OWNER_APPROVED` / `TERMINATED` states, transition guard (`canTransitionForwardState(from, to, hasOwnerApproval)`), downtime tracking on `PAUSED -> RUNNING`.
- **Files:** `packages/core/src/forward-shadow-engine.ts`, `packages/database/src/forward-shadow-repository.ts`, `scripts/register_exp10_shadow.mjs`.
- **DB:** None (`state varchar(32)` already accommodates all states).
- **Tests:** Unit tests for legal/illegal transitions (block `-> RUNNING` without owner approval); integration test in `se-pg-test`; failure test on corrupt state.
- **Acceptance & Rollback:** `EXP-10` cannot start without `OWNER_APPROVED` log; rollback by deleting/marking `CANCELLED` only pre-start, never mutating `EXP-08`/`09`.

### WS-02: Frozen Specification & Hash Enforcement
- **Reuse:** `DONCHIAN_SWING_CONFIG_HASH` (`6c454019d7daddf2`), `DONCHIAN_SWING_PARAMS` in `packages/core/src/donchian-swing.ts`.
- **Missing:** `EXP10_FORWARD_EXPERIMENT_ID`, `EXP10_FROZEN_SPEC`, and hash assertion inside prospective adapter.
- **Files:** `packages/core/src/donchian-swing.ts`, `packages/core/src/forward-shadow-engine.ts`.
- **Tests:** Unit test verifying hash mismatch throws & logs `CONFIG_HASH_MISMATCH`.
- **Acceptance & Rollback:** Hash verified at registration and every cycle; pure additive constants.

### WS-03: Daily Market-Data Eligibility
- **Reuse:** `validateForwardCandles()` (`forward-shadow-engine.ts`), `sanitizeDonchianCandles()` (`donchian-swing.ts`).
- **Missing:** Per-symbol `1d` freshness guard (`36h`), `openTime >= experimentStartedAtMs`, partial-outage (`>= 4/19` stale -> `DEGRADED`) policy.
- **Files:** `packages/core/src/exp10-shadow.ts` (new isolated adapter).
- **Tests:** Unit tests for incomplete `1d` bar, stale `> 36h`, duplicate, missing gap, and 1-of-19 unavailable isolation.

### WS-04: Deterministic Strategy Evaluation
- **Reuse:** `evaluateDonchianSymbol()` in `packages/core/src/donchian-swing.ts` (already TS/Python parity verified).
- **Missing:** Single-bar prospective wrapper `evaluateExp10OnDailyClose()` returning eligible signal + `next_bar_open` entry (`bars[i+1].open`) + deterministic `signalKey`.
- **Files:** `packages/core/src/exp10-shadow.ts`.
- **Tests:** Unit + parity test against `donchian-swing.ts` on historical `OOS` window.

### WS-05: Portfolio State & Hypothetical Execution
- **Reuse:** `applyDonchianPortfolioCaps` logic (`maxOpen=5`, `maxSameDir=2`, `onePerSymbol=true`) & `simulateTradeOutcome` pattern.
- **Missing:** Stateful cross-day portfolio cap evaluator reading currently `PENDING_OUTCOME` rows from `research_forward_signals` and sorting new signals by `(entryTime, symbol)`.
- **Files:** `packages/core/src/exp10-shadow.ts`, `scripts/run_exp10_forward_shadow_cycle.mjs`.
- **Tests:** Unit + integration tests for simultaneous signals, `maxOpen=5`, `maxSameDir=2`, `REJECTED` signal persistence, and `45`-bar expiry.

### WS-06: Transaction Costs & Funding
- **Reuse:** `computeDonchianCostR()` (`20 bps`, `30 bps`, `1.0 bps/8h` funding).
- **Missing:** Outcome resolver storing `grossR`, `costR20bps`, `netR20bps`, `costR30bps`, `netR30bps`, `fundingBps` on closure.
- **Files:** `packages/core/src/exp10-shadow.ts`.
- **Tests:** Unit tests for `AMBIGUOUS_SL`, `SL`, `TP`, `TIME` exit + dual cost assertions.

### WS-07: Append-Only Evidence & Idempotency
- **Reuse:** `research_forward_signals` (`UNIQUE signal_key`), `research_forward_audit_logs`.
- **Missing:** Additive `research_forward_daily_snapshots` table for daily equity curve, drawdown, and symbol freshness audit.
- **Files & Migration:** `packages/database/drizzle/0022_exp10_forward_portfolio_snapshots.sql`, `packages/database/src/schema.ts`, `packages/database/src/forward-shadow-repository.ts`.
- **Tests:** Integration test in `se-pg-test` verifying duplicate `signal_key` and duplicate `snapshot_date_utc` are idempotent no-ops.
- **Rollback:** Additive table only; `DROP TABLE research_forward_daily_snapshots` (never touches `EXP-08`/`09`).

### WS-08: Performance Analytics
- **Reuse:** `analyzeTradeDependence()` (`dependence-analysis.ts`), `evaluateQualificationMaturity()` (`qualification-engine.ts`).
- **Missing:** Separate prospective-only aggregator separating `eligible`, `accepted`, `rejected`, `open`, and `closed` trades (`20 bps` & `30 bps`).
- **Files:** `packages/core/src/exp10-analytics.ts`.
- **Tests:** Unit tests verifying `REJECTED` and `PENDING_OUTCOME` rows are excluded from closed expectancy/PF.

### WS-09: Symbol Concentration Analysis
- **Reuse:** Per-symbol grouping pattern.
- **Missing:** `summarizeExp10Concentration()` computing net R by symbol, trade count, `%` of positive R from top symbol (`TRXUSDT`), and portfolio expectancy excluding top symbol.
- **Files:** `packages/core/src/exp10-analytics.ts`.
- **Tests:** Unit test reproducing historical `TRXUSDT` `37.9%` concentration metric.

### WS-10: Dashboard Integration
- **Reuse:** `apps/api/src/dashboard.controller.ts` (`prospectiveExperiments`, `analytics/risk`).
- **Missing:** `EXP-10` summary endpoint/payload exposing state, hash, last/next run, equity curve, concentration (`TRXUSDT` share), regime breakdown, and explicit `HYPOTHETICAL — NO REAL EXECUTION` labels.
- **Files:** `apps/api/src/dashboard.controller.ts`, `apps/api/src/dashboard.controller.spec.ts`.
- **Tests:** Controller unit tests verifying historical vs prospective separation and zero secret leakage.

### WS-11: Operational Monitoring & Alerting
- **Reuse:** `upsertAlert()` in `apps/worker/src/monitoring.ts`.
- **Missing:** `checkForwardExperimentsHealth(now)` detecting missed `> 26h` daily run, `> 20%` stale symbols, hash mismatch, or `DD > 15%`.
- **Files:** `apps/worker/src/monitoring.ts`, `apps/worker/src/operational.spec.ts`.
- **Tests:** Unit/integration tests simulating stale `last_evaluation_at` and hash mismatch alerts.

### WS-12: Recovery & Restart Safety
- **Reuse:** `run_exp09_forward_shadow_cron.sh` (`AVAIL_MEM_MB >= 512`, `/tmp/*.lock`).
- **Missing:** `scripts/run_exp10_forward_shadow_cycle.mjs` + `scripts/run_exp10_forward_shadow_cron.sh` with chronological catch-up (up to `7d`) from `last_evaluation_at` and atomic DB transaction per daily bar.
- **Tests:** Crash/restart simulation test on `se-pg-test` confirming zero skipped or duplicated days.

### WS-13: Security & Environment Configuration
- **Reuse:** Staging container Postgres env extraction (no hardcoded secrets, no exchange keys, no Telegram tokens).
- **Missing:** Fail-closed env check (`EXP10_ENABLED=true` required in addition to DB `state === 'RUNNING'`).
- **Tests:** Negative test confirming runner exits cleanly when `EXP10_ENABLED !== 'true'` or DB `state !== 'RUNNING'`.

### WS-14: Testing & Validation
- **Scope:** Full `pnpm -r build`, `core`, `api`, `worker` (`se-pg-test`), and Python `unittest` suites + dry-run cycle on `se-pg-test` with `EXP-08`/`EXP-09` hash verification.

### WS-15: Controlled Activation Procedure (Owner-Gated)
- **Sequence:** (1) Register `EXP-10` in `READY`/`OWNER_APPROVED` state -> (2) Owner explicit start command -> (3) Add `8 0 * * *` cron entry -> (4) Verify first `00:08 UTC` run logs & `EXP-08`/`09` untouched.
