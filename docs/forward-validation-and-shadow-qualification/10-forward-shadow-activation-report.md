# 10 — Forward Shadow Activation Report (`EXP-08-FORWARD-SHADOW-V1`)

**Date:** 2026-11-21  
**Operational Status:** **`RUNNING_AWAITING_FIRST_PROSPECTIVE_OBSERVATION`**  
**Strategy Research Status:** **`RESEARCH_CANDIDATE`** (`autoApproveAllowed = false`)

---

## 1. Activation & Verification Summary

1. **Starting Branch & Commit:** `research/forward-validation-and-shadow-qualification` @ `483d832` (based on `research/volatility-forward-shadow-generalization` @ `3624338`).
2. **Final Commit:** Recorded in Git history on `research/forward-validation-and-shadow-qualification` (clean working tree, not pushed or merged).
3. **Migration Status & Target Database:** Applied [0020_isolated_forward_shadow.sql](file:///home/deploy/Signal-engine/packages/database/drizzle/0020_isolated_forward_shadow.sql) to the isolated staging/research database (`signal_engine_staging` in `signal-engine-staging-postgres`) after creating and verifying backup `backups/signal_engine_staging_20261121T080830Z.sql.gz` (SHA-256 `985ec428e228af9f439935e2f3c7460601ec8c9336e89c2593823c86b143263b`). Created `research_forward_experiments`, `research_forward_signals`, and `research_forward_audit_logs`.
4. **Experiment ID & State:** `EXP-08-FORWARD-SHADOW-V1` — **`RUNNING`**.
5. **Initialization & Start Timestamp:** `2026-11-21T08:09:40.278Z` (`INITIALIZED` -> `STARTED_BY_OWNER` audited in `research_forward_audit_logs`).
6. **Frozen Manifest Hash:** `b62f70677f206c08` ([exp08-baseline-manifest.json](file:///home/deploy/Signal-engine/artifacts/volatility-forward-shadow/exp08-baseline-manifest.json)); dataset SHA-256 `b1aaea032388c82baafb9759247f5e42e878f4be77cbdcbd0b6f1127931459c6`.
7. **Scheduling Mechanism & Cadence:** Hourly cron (`2 * * * *`) executing [run_forward_shadow_cron.sh](file:///home/deploy/Signal-engine/scripts/run_forward_shadow_cron.sh) -> [run_forward_shadow_cycle.mjs](file:///home/deploy/Signal-engine/scripts/run_forward_shadow_cycle.mjs), protected by `/tmp/exp08-forward-shadow-v1.lock` and `>= 128 MB` free swap preflight.
8. **Public Market-Data Coverage:** `19/19` active Binance USD-M perpetuals (`1h` public `/fapi/v1/klines`); `TONUSDT` disabled; `0` Twelve Data credits consumed.
9. **Prospective Observations Persisted:** `0` (`RUNNING_AWAITING_FIRST_PROSPECTIVE_OBSERVATION` — pre-start `06:59:59.999Z` candle was strictly rejected as `NO_FORWARD_BARS_AFTER_EXPERIMENT_START`; first eligible prospective `1h` bar closes at `2026-11-21T08:59:59.999Z`).
10. **Resolved Forward Trades:** `0` (review milestones `30` / `50` / `75` / `100` pending prospective collection).
11. **Duplicate Prevention & Reconciliation:** Verified across `3` consecutive `RUNNING` cycles (`signal_key` unique constraint, lock file, `last_reconciliation_at` updated, `0` discrepancies).
12. **Test Results (Verified Prior to Activation Commit):** `pnpm typecheck` (`8/8`), `@signal-engine/core` (`109` passed), `@signal-engine/api` (`24` passed), `@signal-engine/worker` (`35` passed), `@signal-engine/market-data` (`44` passed, `4` skipped `twelve-data.live.spec.ts`), `pytest` (`69` passed).
13. **Resource Usage & Operational Health:** `4` CPUs, `7.8 GiB` RAM, `>= 128 MB` free swap preflight enforced; `signal-engine-staging-redis` (`PONG`) and `signal-engine-staging-postgres` healthy.
14. **Safety Restrictions Verified:** `tradingExecution=false`, `strategy_configs` = `6` total / `0` enabled / `0` approved, `shadow_signal_evaluations` = `37` preserved, `TONUSDT` disabled, `.env.staging` unmodified, `0` Twelve Data credits spent, `DEEPSEEK_API_KEY` unset.
15. **Unresolved Issues:** None operationally; prospective forward sample is `0` until subsequent `1h` bars close.
16. **Production Confirmation:** No live trading, no exchange orders, no production strategy activation, no production Telegram messages, and no deployment occurred.
