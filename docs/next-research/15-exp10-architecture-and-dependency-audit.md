# EXP-10 Architecture & Dependency Audit

**Audit Date (UTC):** 2026-11-30  
**Candidate Strategy:** `NX-SWING-1D-DONCHIAN-TREND-V1` v1.0.0 (`configHash: 6c454019d7daddf2`)  
**Proposed Experiment ID:** `EXP-10-SWING-1D-DONCHIAN-SHADOW-V1`  
**Scope:** Read-only architecture audit and preparation. Nothing registered, scheduled, or started.

---

## 1. Actual Execution Path of Existing Forward Experiments (`EXP-08` & `EXP-09`)

Code inspection of `apps/worker/src/main.ts`, `apps/worker/src/scanner.ts`, `packages/core/src/forward-shadow-engine.ts`, and `scripts/` confirms that isolated forward experiments (`EXP-08` and `EXP-09`) do **not** run inside BullMQ `apps/worker` (`runShadowEvaluationCycle` in `scanner.ts` serves the legacy shadow pipeline). Instead, they execute as standalone host-cron processes:

1. **Cron Trigger (`crontab -l`):**
   - `EXP-08`: `2 * * * * /home/deploy/Signal-engine/scripts/run_forward_shadow_cron.sh` (hourly at `:02`)
   - `EXP-09`: `2 */4 * * * /home/deploy/Signal-engine/scripts/run_exp09_forward_shadow_cron.sh` (every 4h at `:02`)
2. **Wrapper Preflight (`run_*_cron.sh`):**
   - Checks `AVAIL_MEM_MB >= 512` via `free -m`.
   - Reads Postgres credentials from `signal-engine-staging-postgres` container env and exports `DATABASE_URL`.
3. **Standalone Cycle Runner (`scripts/run_forward_shadow_cycle.mjs`, `scripts/run_exp09_forward_shadow_cycle.mjs`):**
   - Acquires `/tmp/*.lock` file lock.
   - Queries `getForwardExperimentDb()` from `@signal-engine/database`. Exits cleanly if row is absent or `state !== "RUNNING"`.
   - Verifies `configurationHash` against frozen constant; logs `CONFIG_HASH_MISMATCH` to `research_forward_audit_logs` and aborts on mismatch.
   - Fetches public Binance USD-M `https://fapi.binance.com/fapi/v1/klines` (0 exchange credentials, 0 Twelve Data credits).
   - Evaluates prospective signals (`openTime >= experimentStartedAtMs`, `complete === true`), applies portfolio/cluster caps, inserts via `insertForwardSignalIdempotentDb()` (`ON CONFLICT (signal_key) DO NOTHING`), resolves `PENDING_OUTCOME` signals via `updateForwardSignalOutcomeDb()`, and updates `research_forward_experiments.checkpoint` + timestamps.
4. **API & Dashboard (`apps/api/src/dashboard.controller.ts`):**
   - Queries `listForwardSignalsDb(EXP08_FORWARD_EXPERIMENT_ID)` and `listForwardSignalsDb(EXP09_FORWARD_EXPERIMENT_ID)` directly (hardcoded IDs; does not dynamically iterate all `research_forward_experiments`).

---

## 2. Reusable Platform Components vs Missing Gaps for EXP-10

| Component | Location | Status for EXP-10 | Gap / Required Work |
| :--- | :--- | :--- | :--- |
| Deterministic Strategy Core | `packages/core/src/donchian-swing.ts` | **REUSABLE (PASS)** | Already TS/Python parity-verified (`0` mismatches on 403 raw / 108 capped trades). Needs a thin prospective single-bar adapter (`evaluateExp10OnLatestDailyBar`) enforcing `openTime >= experimentStartedAtMs` and returning `next_bar_open` + `signalKey`. |
| Forward DB Schema | `packages/database/drizzle/0020_isolated_forward_shadow.sql` | **REUSABLE WITH ADDITIONS** | `research_forward_experiments`, `research_forward_signals`, `research_forward_audit_logs` exist. Missing dedicated columns/table for daily portfolio equity curve, separate `20bps`/`30bps` + funding fields (currently only single `realized_net_r`), and symbol concentration snapshots (can be additive migration `0022` or structured JSONB + additive equity table). |
| Forward Repository | `packages/database/src/forward-shadow-repository.ts` | **REUSABLE WITH ADDITIONS** | `upsertForwardExperimentDb`, `insertForwardSignalIdempotentDb`, `listPendingForwardSignalsDb`, `updateForwardSignalOutcomeDb`, `appendForwardAuditLogDb` exist. Needs state-transition guard helper and equity-snapshot persistence. |
| Candle Validation | `packages/core/src/forward-shadow-engine.ts` (`validateForwardCandles`) | **REUSABLE** | Handles incomplete, duplicate, future-timestamp, stale, and missing-candle checks (`expectedBarMs = 86_400_000`). |
| Cost & Dependence Analytics | `packages/core/src/cost-model.ts`, `dependence-analysis.ts`, `qualification-engine.ts` | **REUSABLE** | Preserved `cost-v2-20bps`, `cost-v3-30bps`, 4h/daily clustering, and `evaluateQualificationMaturity()`. |
| Lifecycle Guardrails | `forward-shadow-engine.ts` (`ForwardExperimentState`) | **PARTIAL / MISSING GUARDS** | Has `DRAFT..RUNNING..PAUSED..COMPLETED..FAILED..CANCELLED`, but lacks `OWNER_APPROVED` / `TERMINATED` explicit transition matrix and downtime-preserving `PAUSED -> RUNNING` resume helper. |
| Daily Runner & Wrapper | — | **NOT IMPLEMENTED** | Needs `scripts/run_exp10_forward_shadow_cycle.mjs` + `scripts/run_exp10_forward_shadow_cron.sh` (daily after `00:05 UTC`, staggered from `:02` EXP-08/09 runs). |
| Dashboard Integration | `apps/api/src/dashboard.controller.ts` | **NOT IMPLEMENTED** | Hardcodes `exp08` and `exp09`; must add `EXP-10` summary, symbol concentration (`TRXUSDT` share), equity curve, and hypothetical labels. |
| OPS Alerting | `apps/worker/src/monitoring.ts` | **NOT IMPLEMENTED** | `monitoring.ts` has `0` checks for `research_forward_experiments` (missed daily evaluation, stale candles, hash mismatch, drawdown). |
