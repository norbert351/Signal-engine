# 02 — Milestone 6.1: Forward Shadow Start Readiness

**Experiment ID:** `EXP-08-FORWARD-SHADOW-V1`  
**Strategy Reference:** `MB-VOLATILITY-01:1h_LONG:EXP-08-COMBINED`  
**Current State:** `IMPLEMENTATION_COMPLETE_NOT_STARTED` (awaiting explicit owner authorization)

---

## 1. Preflight Verification Results

| Check | Result | Evidence |
| --- | --- | --- |
| Frozen Config Hash (`b62f70677f206c08`) | **PASS** | Verified in `exp08-baseline-manifest.json` & `forward-shadow-engine.ts` |
| Database Isolation (`0020_isolated_forward_shadow.sql`) | **PASS** | Dedicated tables (`research_forward_experiments`, `research_forward_signals`, `research_forward_audit_logs`); `37` production `shadow_signal_evaluations` untouched; `strategy_configs` `0/6` enabled/approved |
| Live Market-Data Readiness (Binance USD-M `/fapi/v1/klines`) | **PASS** | **`19/19`** active symbols healthy (`BTCUSDT` & `ETHUSDT` latest finalized `1h` bar `2026-11-21T06:59:59.999Z`, `55` min old); `0` Twelve Data credits used; `TONUSDT` disabled |
| Signal, Cluster-Risk & `outcome-v3` Pipeline | **PASS** | Verified in `forward-shadow-engine.spec.ts` & `run_forward_shadow_cycle.mjs` (cluster cap `2`, `1.50R` budget, ATR% vol sizing, `outcome-v3` resolution & reconciliation) |
| Idempotency & Duplicate Runner Protection | **PASS** | Lock file `/tmp/exp08-forward-shadow-v1.lock` + unique `signal_key` (`onConflictDoNothing`) + `PENDING_OUTCOME` atomic update |
| Read-Only Monitoring APIs | **PASS** | `12` `@Get` routes under `/api/v1/research/forward-shadow/*`, `24/24` API tests pass |
| `DEEPSEEK_API_KEY` | **UNSET** | Deterministic fallback active (`$0` AI spend) |
| `tradingExecution` | **`false`** | Verified; no order placement, wallet, or exchange credentials |

---

## 2. Explicit Owner-Controlled Start Procedure
The experiment **has NOT been started automatically**. To authorize and start `EXP-08-FORWARD-SHADOW-V1`:
1. Apply migration `0020_isolated_forward_shadow.sql` to the target research database.
2. Run `node scripts/run_forward_shadow_cycle.mjs` once to initialize `EXP-08-FORWARD-SHADOW-V1` in `READY` state.
3. **Explicit Owner Authorization:** Update `research_forward_experiments` for `EXP-08-FORWARD-SHADOW-V1`: set `state = 'RUNNING'`, `started_at = now()`, and append a `STARTED_BY_OWNER` row to `research_forward_audit_logs`.
4. **Stop / Pause / Recovery:** Set `state = 'PAUSED'` to halt new signal generation while preserving checkpoints and resolving open outcomes; re-run `run_forward_shadow_cycle.mjs` to resume cleanly.
