# Shadow Outcome Integrity Report (Stage 13)

**Date:** 2026-11-20  
**Files Audited & Updated:** [shadow-tracker.ts](file:///home/deploy/Signal-engine/packages/core/src/shadow-tracker.ts), [scanner.ts](file:///home/deploy/Signal-engine/apps/worker/src/scanner.ts), [shadow-accounting.ts](file:///home/deploy/Signal-engine/packages/core/src/shadow-accounting.ts)

---

## 1. Pipeline Integrity Verification

1. **One Canonical Signal -> At Most One Shadow Evaluation:**
   - `runShadowEvaluationCycle()` persists `strategy_signals` with unique `signal_key` (`sig-id-v1`) and skips duplicates (`if (sigRes.isDuplicate) continue`).
   - `persistShadowSignalEvaluation()` uses `evaluationKey: shadow:${pipeRes.signalKey}` with `onConflictDoNothing`, preventing worker restarts or duplicate cycles from creating duplicate shadow evaluations.
2. **Invalid Setups Blocked from `ACTIVE`:**
   - `nonStrategyBlockers` (`intelEval.hardBlockers` + `risk.reasons` excluding `strategy_disabled`/`strategy_unapproved`) route invalid setups to `lifecycleState: "CANCELLED"` and `outcomeStatus: "INVALIDATED"`.
3. **Outcome & Transition Integrity:**
   - Transitions in `shadow_signal_transitions` are append-only (`DETECTED -> ACTIVE -> ... -> CLOSED`) and validated by `reconcileShadowEvaluations()`.
   - `AMBIGUOUS_INTRABAR` outcomes are classified separately (`resolved: false`, `ambiguous: true`) and excluded from win/loss metrics in `computeShadowPerformance()`.
   - Open evaluations (`PENDING`, `PARTIAL_OPEN`) are excluded from completed performance.
   - **Fixed in this milestone:** `buildOutcome()` in `shadow-tracker.ts` now computes `realizedR` from `blendedGross / riskPct` on partial exits (`TP1 -> SL` / `TP1 -> EXPIRED`), and open `TP1` partial positions with `tp2` remaining are marked `resolved: false` until `TP2`, `SL`, or `EXPIRED`.
4. **Staging Evidence Preservation:**
   - All `37` existing `shadow_signal_evaluations` rows in `signal_engine_staging` were preserved untouched.
