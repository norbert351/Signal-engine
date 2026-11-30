# EXP-10 Implementation & Test Report (WS-01 through WS-14)

**Date (UTC):** 2026-11-30  
**Experiment ID (Prepared, Not Registered):** `EXP-10-SWING-1D-DONCHIAN-SHADOW-V1`  
**Strategy:** `NX-SWING-1D-DONCHIAN-TREND-V1` v1.0.0 (`configHash: 6c454019d7daddf2`)  
**Status:** **STOPPED AT OWNER CHECKPOINT** (`EXP-10` NOT registered, NOT started, `EXP10_ENABLED` NOT set, cron NOT scheduled, `tradingExecution = false`).

---

## 1. Resolution of `00:08 UTC` Scheduling vs Next-Candle-Open Timing

- **Problem:** Historical backtesting (`donchian-swing.ts` / `run_nextgen_backtests.py`) fills at `bars[i+1].open` (`00:00:00 UTC`), whereas prospective daily evaluation runs at `00:08 UTC` (8 minutes after daily close). Using `00:00:00 UTC` open at `00:08 UTC` would constitute an 8-minute retrospective lookahead fill.
- **Implemented Prospective Execution Model (`PROSPECTIVE_LIVE_PRICE_AT_EVAL`):**
  - Implemented in [exp10-shadow.ts](file:///home/deploy/Signal-engine/packages/core/src/exp10-shadow.ts) (`evaluateExp10OnDailyClose`).
  - `entryPrice = livePriceAtEval` (the actual market price captured at `evalTimeMs`, e.g. `00:08 UTC`) and `entryTime = evalTimeMs`.
  - Stop-loss (`max(2.0 * ATR(14), 3.0% * entryPrice)`) and `3.0R` take-profit are anchored to `entryPrice`; signals where price already breached the structural stop before `evalTimeMs` are rejected (`STOP_ALREADY_BREACHED_AT_EVAL`).
  - `referenceNextBarOpen` (`00:00 UTC` open) and `entrySlippageVsOpenBps` are logged as telemetry in `metadata` for full audit transparency without claiming historical fill parity.

---

## 2. Implemented Files (WS-01 through WS-14)

| Workstream | Artifact | Purpose |
| :--- | :--- | :--- |
| WS-01..06 | [exp10-shadow.ts](file:///home/deploy/Signal-engine/packages/core/src/exp10-shadow.ts) | Lifecycle transition guards (`OWNER_APPROVED`, `TERMINATED`, resume downtime), hash enforcement (`6c454019d7daddf2`), `36h` freshness, prospective `livePriceAtEval` entry, `maxOpen=5`/`maxSameDir=2`/`onePerSymbol` caps, dual `20/30 bps` + `1 bps/8h` funding outcome resolver (`AMBIGUOUS_SL` conservative). |
| WS-07 | [0022_exp10_forward_portfolio_snapshots.sql](file:///home/deploy/Signal-engine/packages/database/drizzle/0022_exp10_forward_portfolio_snapshots.sql), [schema.ts](file:///home/deploy/Signal-engine/packages/database/src/schema.ts), [forward-shadow-repository.ts](file:///home/deploy/Signal-engine/packages/database/src/forward-shadow-repository.ts) | Additive `research_forward_daily_snapshots` table (`UNIQUE(research_experiment_id, snapshot_date_utc)`) + idempotent insert/list helpers. |
| WS-08, 09 | [exp10-analytics.ts](file:///home/deploy/Signal-engine/packages/core/src/exp10-analytics.ts) | Prospective-only summary (separating `eligible/accepted/rejected/open/closed`), `TRXUSDT` share & ex-top-symbol metrics, regime breakdown. |
| WS-10 | [dashboard.controller.ts](file:///home/deploy/Signal-engine/apps/api/src/dashboard.controller.ts) | `prospectiveExperiments.exp10`, `analytics/risk` (`exp10Open`, `exp10RiskSpec`), and `@Get("experiments/exp10")` with explicit `hypotheticalOnly: true, tradingExecution: false` labels. |
| WS-11 | [monitoring.ts](file:///home/deploy/Signal-engine/apps/worker/src/monitoring.ts) | `evaluateExp10AlertConditions()` & `checkExp10ForwardHealth()` (`system_alerts` only; zero alerts when unregistered; no Telegram). |
| WS-12, 13 | [run_exp10_forward_shadow_cycle.mjs](file:///home/deploy/Signal-engine/scripts/run_exp10_forward_shadow_cycle.mjs), [run_exp10_forward_shadow_cron.sh](file:///home/deploy/Signal-engine/scripts/run_exp10_forward_shadow_cron.sh) | Fail-closed daily runner (`EXP10_ENABLED=true` AND DB `state=RUNNING`), lockfile, `512 MiB` preflight, idempotent signal/snapshot persistence. |
| WS-14 | [exp10-shadow.spec.ts](file:///home/deploy/Signal-engine/packages/core/src/exp10-shadow.spec.ts), [exp10-monitoring-and-cycle.spec.ts](file:///home/deploy/Signal-engine/apps/worker/src/exp10-monitoring-and-cycle.spec.ts), [dashboard.controller.spec.ts](file:///home/deploy/Signal-engine/apps/api/src/dashboard.controller.spec.ts) | Unit, fail-closed, monitoring, dashboard, and dual-cost outcome tests. |

---

## 3. Build & Test Verification Results

- `pnpm -r build`: all `5` workspace packages built cleanly (`exit 0`).
- `@signal-engine/core`: **`29` test files, `152` tests passed** (including `7/7` in `exp10-shadow.spec.ts` and `7/7` in `donchian-swing.spec.ts`).
- `@signal-engine/api`: **`6` test files, `38` tests passed**.
- `@signal-engine/worker`: **`9` test files, `59` tests passed** (using `se-pg-test` `:15532`).
- Python `unittest`: **`10/10` tests passed**.

---

## 4. Protected State Confirmed Intact

- `EXP-08-FORWARD-SHADOW-V1`: `b62f70677f206c08`, `RUNNING`
- `EXP-09-HTF-A2-BFG-SHADOW-V1`: `f97254aabcaeb0b8`, `RUNNING`
- `TONUSDT`: `enabled = false`, `available = false`
- All `12` next-generation strategies: `DISABLED`, `tradingExecution = false`
- `crontab -l`: only `EXP-08` and `EXP-09` active; `EXP-10` NOT registered, NOT started, and NOT scheduled.
