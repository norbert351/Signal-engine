# Signal Engine — Independent Qualification & Launch Audit Report

**Audit Date (UTC):** `2026-12-02`
**Branch:** `research/strategy-qualification-and-telegram-launch`
**Overall Audit Verdict:** **0 Critical, 0 High findings** (1 Medium, 2 Low findings documented).

---

## 1. Audited Scope

1. Statistical promotion gates (`packages/core/src/qualification-engine.ts`) and frozen eligibility registry (`packages/core/src/strategy-selection-engine.ts`).
2. Telegram signal formatter (`packages/core/src/signal-output.ts`) and AI price isolation (`validateAiContextNote`).
3. Private public-launch simulation (`apps/worker/src/telegram-launch-simulation.spec.ts`) and fail-closed dispatch gate (`apps/worker/src/telegram-gate.ts`).
4. Qualification & evidence deliverables (`docs/strategy-qualification/*.md`, `publication-configs/*.json`, `owner-approval-packages/*.md`).
5. Protected staging experiments (`EXP-08`, `EXP-09`, `EXP-10`) and paused public Telegram delivery state.

---

## 2. Audit Findings

### Medium
1. **Unregistered `strategyId` fallback in `resolveAuthoritativeQualificationStatus` (`packages/core/src/strategy-selection-engine.ts:55-64`):**
   - `resolveAuthoritativeQualificationStatus(strategyId, callerStatus)` only overrides `callerStatus` when `FROZEN_STRATEGY_ELIGIBILITY_REGISTRY[strategyId]` is defined (`frozen !== undefined && frozen !== "QUALIFIED"`). An unregistered `strategyId` passed with `callerStatus: "QUALIFIED"` falls back to `callerStatus` (preserved as-is to avoid breaking synthetic/unit test fixtures that pass custom IDs; production dispatch remains gated by `bot_runtime_state.paused = true`, `TELEGRAM_DELIVERY_ENABLED` unset, and `FROZEN_STRATEGY_ELIGIBILITY_REGISTRY`).

### Low
1. **Event strategy ID mapping between frozen registry and DB (`portfolio-baseline.md`, `strategy-qualification-report.md`):**
   - `FROZEN_STRATEGY_ELIGIBILITY_REGISTRY` tracks `fed-rate-surprise`, `cpi-momentum-breakout`, and `nfp-volatility-expansion` (`INSUFFICIENT_EVIDENCE`), while `event_strategy_configs` in PostgreSQL tracks `pre-event-positioning`, `post-event-momentum`, and `post-event-reversal` (`enabled = false`, `0` `event_backtest_runs`). Clarified in `strategy-qualification-report.md`.
2. **Doc/comment naming clarifications:**
   - Updated `telegram-launch-readiness.md` to reference `evaluatePreSendGates` (instead of `validatePreSendGate`) and clarified `QUALIFIED_FOR_OWNER_REVIEW` vs `QUALIFIED_FOR_REVIEW` in `strategy-qualification-report.md`.

---

## 3. Verified Clean Controls

- All 14 statistical/integrity gates in `evaluateQualificationMaturity` remain unweakened; `autoApproveAllowed: false` is hardcoded on every return path.
- `FROZEN_STRATEGY_ELIGIBILITY_REGISTRY` contains 34 strategies with **0** `QUALIFIED` entries.
- `formatCryptoSignalHtml` includes `signalId`, `createdAt`, `candleCloseTime`, and `Invalidation:` while preserving AI price isolation.
- Zero leaked secrets across all deliverables; `EXP-08`, `EXP-09`, `EXP-10` remain `RUNNING` with intact hashes; `TELEGRAM_DELIVERY_ENABLED` remains unset and `bot_runtime_state.telegram_signal_delivery.paused = true`.
