# EXP-10 Readiness Report: `EXP-10-SWING-1D-DONCHIAN-SHADOW-V1`

**Audit Date (UTC):** 2026-11-30  
**Candidate:** `NX-SWING-1D-DONCHIAN-TREND-V1` v1.0.0 (`configHash: 6c454019d7daddf2`)  
**Current Qualification Status:** **`INCONCLUSIVE`** (`bonferroniSignificant = false`, `p = 0.06002 > 0.004167`)  
**Overall Readiness Verdict:** **`READY WITH BLOCKERS`** (Architecture and deterministic strategy core are proven and parity-verified; EXP-10-specific prospective runner, lifecycle guards, snapshot migration, monitoring, dashboard, and owner approvals are not yet implemented/granted.)

---

## 1. Readiness Matrix

| Area | Status | Evidence & Notes |
| :--- | :--- | :--- |
| Frozen Strategy Spec & Hash (`6c454019d7daddf2`) | **PASS** | [strategy_specs.json](file:///home/deploy/Signal-engine/research/crypto_next_generation/strategy_specs.json), unchanged. |
| Deterministic TS Implementation & Unit Tests | **PASS** | [donchian-swing.ts](file:///home/deploy/Signal-engine/packages/core/src/donchian-swing.ts), `7/7` tests in `donchian-swing.spec.ts`. |
| TS / Python Parity (16 Fixtures + 19 Symbols × 3y) | **PASS** | [donchian_parity_report.json](file:///home/deploy/Signal-engine/research/crypto_next_generation/donchian_parity_report.json): `0` mismatches (`403` raw / `108` capped trades). |
| Historical Qualification (Bonferroni `alpha = 0.004167`) | **FAIL** | `p = 0.06002 > 0.004167` -> remains `INCONCLUSIVE` / `DISABLED` (SHADOW is the appropriate next evidence stage, not `QUALIFIED`). |
| Forward DB Core Tables (`0020_isolated_forward_shadow.sql`) | **PASS** | `research_forward_experiments`, `research_forward_signals`, `research_forward_audit_logs` live and active for `EXP-08`/`09`. |
| VPS Capacity & Binance Public Data Access | **PASS** | `3.2 GiB` available RAM, `CPU PSI avg60=32.62%`, `18G` disk free; `00:08 UTC` daily run uses `< 2s` CPU & `95` weight. |
| Daily Equity/Drawdown Snapshot Table (`0022`) | **NOT IMPLEMENTED** | Additive migration `0022_exp10_forward_portfolio_snapshots.sql` specified in [18-exp10-implementation-plan.md](file:///home/deploy/Signal-engine/docs/next-research/18-exp10-implementation-plan.md). |
| Prospective Daily Adapter & Cron Runner (`00:08 UTC`) | **NOT IMPLEMENTED** | Needs `packages/core/src/exp10-shadow.ts` + `scripts/run_exp10_forward_shadow_cycle.mjs` + `run_exp10_forward_shadow_cron.sh`. |
| Lifecycle Transition Guards (`OWNER_APPROVED`, `TERMINATED`) | **NOT IMPLEMENTED** | Needs explicit guard helper enforcing `OWNER_APPROVED` before `RUNNING` and preserving downtime on resume. |
| OPS Forward-Experiment Monitoring (`monitoring.ts`) | **NOT IMPLEMENTED** | `apps/worker/src/monitoring.ts` currently has `0` forward-experiment health checks. |
| Dashboard Integration & Concentration View | **NOT IMPLEMENTED** | `apps/api/src/dashboard.controller.ts` hardcodes `exp08`/`exp09` only. |
| Owner Approval to Implement & Register/Start `EXP-10` | **BLOCKED** | Explicitly prohibited in current mission; requires separate owner authorization. |

---

## 2. Protected State Verification

- `EXP-08-FORWARD-SHADOW-V1`: `b62f70677f206c08`, `RUNNING` (untouched).
- `EXP-09-HTF-A2-BFG-SHADOW-V1`: `f97254aabcaeb0b8`, `RUNNING` (untouched).
- `TONUSDT`: `enabled = false, available = false` (untouched).
- All `12` next-generation strategies: `DISABLED`, `tradingExecution = false`.
- Production (`:4400`), `main` branch, and Telegram: untouched.
