# 06. Independent Audit, Statistical Reconciliation & EXP-10 Shadow Activation Sign-Off

## 1. Verdict: `AUDIT PASSED, EXP-10 SHADOW ACTIVATED`

## 2. Independent Code Audit (`research` Subagent `0c4a927e`)

- **Critical Findings**: `0`
- **High Findings Remediated**:
  1. Added `FROZEN_STRATEGY_ELIGIBILITY_REGISTRY` & `resolveAuthoritativeQualificationStatus` in `packages/core/src/strategy-selection-engine.ts` and `mode: "RESEARCH_BACKTEST" | "LIVE_SELECTION"` in `packages/core/src/strategy-intelligence-catalogue.ts` so none of the 19 retired or 5 insufficient-evidence strategies can bypass eligibility even if a caller passes `"QUALIFIED"`.
  2. Changed BullMQ `"notification-delivery"` worker concurrency from `2` to `1` in `apps/worker/src/main.ts` to prevent concurrent duplicate Telegram dispatch races.
- **Medium/Low Findings Remediated**:
  1. Added `!Number.isFinite(...)` checks in `selectActionableSignal` so `NaN` / missing numeric evidence fails closed.
  2. Added `AbortSignal.timeout(15_000)` on Binance public fetches and PID-liveness lock cleanup in `scripts/run_exp10_forward_shadow_cycle.mjs`.
  3. Wrapped `JSON.parse` in `try/catch` in `apps/api/src/dashboard.controller.ts` (`signalQualitySummary`).

## 3. EXP-10 Statistical Discrepancy Reconciliation (`exp10_statistical_reconciliation.json`)

- **Previous (`track_b_swing_results.json` / `donchian_parity_report.json`)**: `1,095` `1d` bars/symbol -> `netExpectancy20bpsR = +0.2828R`, `PF = 1.4694`, `OOS = +0.5238R`, `OOS PF = 1.9648`, `pValue = 0.06002` (un-multiplied), `CI = [+0.0041R, +0.6449R]`.
- **Latest (`snap-46d5ca6a3d242516`)**: `1,097` `1d` bars/symbol (`+2` trailing OOS days) -> `netExpectancy20bpsR = +0.2792R`, `PF = 1.4634`, `OOS = +0.5120R`, `OOS PF = 1.9430`, `bonferroniP = 0.463576` (`0.038631 * 12`), `PCG32 CI = [-0.0183R, +0.5986R]`.
- Reconciled to 5 decimal places (`reconcile_exp10_stats.py`); EXP-10 remains statistically unqualified for live delivery, justifying prospective shadow collection only.

## 4. EXP-10 Conditional Shadow Activation & Post-Activation Evidence

- **Activation Timestamp**: `2026-12-01 10:54:24.254915+00` (`state = RUNNING`, hash `6c454019d7daddf2`)
- **Cron Schedule**: `8 0 * * * EXP10_ENABLED=true /home/deploy/Signal-engine/scripts/run_exp10_forward_shadow_cron.sh >> /tmp/exp10-forward-shadow.log 2>&1`
- **First & Second Cycle Runs**: `skipped: false`, `snapshotDateUtc: 2026-12-01`, `1` idempotent snapshot row in `research_forward_daily_snapshots`, `persistedAccepted: 0`, `persistedRejected: 0`, `outcomesResolved: 0`.
- **Protected Systems**: `EXP-08` (`RUNNING`, `b62f70677f206c08`), `EXP-09` (`RUNNING`, `f97254aabcaeb0b8`), `telegram_signal_delivery.paused = true`, `notification_deliveries = 0`, `TONUSDT` (`f|f`), `tradingExecution = false`, `autoPromotionAllowed = false`, `autoRetrainAllowed = false`.

## 5. Regression (`task-2336`)

- `pnpm -r build`: `5` workspace projects (`0` errors)
- `@signal-engine/core`: `36` files, `194` passed (`0` failed)
- `@signal-engine/api`: `6` files, `38` passed (`0` failed)
- `@signal-engine/worker`: `10` files, `78` passed (`0` failed)
- Python `unittest`: `26` tests in `0.415s`, `OK`
- **Total**: `336` passed, `0` failed, `0` skipped.
