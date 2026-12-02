# Signal Engine — Formal Strategy Qualification & Publication Approval Report

**Date (UTC):** `2026-12-02`
**Authoritative Registry:** `FROZEN_STRATEGY_ELIGIBILITY_REGISTRY` (`packages/core/src/strategy-selection-engine.ts`)

---

## 1. Two-Stage Qualification & Approval Architecture

1. **Stage A — Statistical Research Qualification (`evaluateQualificationMaturity`):**
   - Evaluates deterministic historical + prospective evidence against all 14 hard gates (`totalTrades >= 100`, `oosTrades >= 30`, `effectiveSampleSize >= 30`, `overallPf >= 1.0`, `oosPf >= 1.15`, `oosNetExpectancy > 0`, `maxDrawdownPct <= 20%`, `walkForwardPositiveRatio >= 0.5`, `crossSymbolConsistent`, `clusterCi95Lower > 0`, `statisticallySignificantAfterMultipleTesting`, `parameterStable`, `noLookahead`, `dataQualityValid`).
   - Enforces `autoApproveAllowed: false`.
2. **Stage B — Explicit Owner Authorization for Telegram Publication:**
   - Even if a strategy reaches `QUALIFIED_FOR_OWNER_REVIEW`, `resolveAuthoritativeQualificationStatus` and `selectActionableSignal` keep it blocked from live Telegram delivery until an explicit owner authorization updates the authoritative registry and publication configuration, and `evaluateTelegramDispatchAuthorization` confirms `bot_runtime_state.telegram_signal_delivery.paused === false`, `TELEGRAM_DELIVERY_ENABLED === "true"`, `runtimeAuthorized === true`, and `readRedisAuthorization() === true`.

---

## 2. Qualification Outcomes Across All 34 Strategies

| Status | Count | Strategies |
|---|---:|---|
| `APPROVED_FOR_TELEGRAM` | **0** | None |
| `QUALIFIED_FOR_OWNER_REVIEW` (`QUALIFIED_FOR_REVIEW` in `qualification-engine.ts`) | **0** | None (0 strategies pass all multiple-testing + cluster CI gates) |
| `SHADOW_ONLY` | **1** | `NX-SWING-1D-DONCHIAN-TREND-V1` (`EXP-10`, `6c454019d7daddf2`) |
| `RESEARCH_RETAINED` | **4** | `SQ-SWING-4H-DAILY-PULLBACK-V1`, `SQ-INTRA-1H-VOL-EXP-V1`, `NX-SWING-1D-PULLBACK-SWING-V1`, `NX-SWING-4H-EMA-TREND-V1` |
| `INSUFFICIENT_EVIDENCE` | **7** | `SQ-SWING-1D-VOL-EXP-TREND-V1`, `SQ-SWING-1D-SWEEP-CONT-V1`, `ORIG-SWING-1D-TSMOM-VOL-TARGET-V1`, `OSS-SWING-1D-ICHIMOKU-CLOUD-V1`, `fed-rate-surprise` (`pre-event-positioning`), `cpi-momentum-breakout` (`post-event-momentum`), `nfp-volatility-expansion` (`post-event-reversal`) |
| `RETIRED` | **22** | 6 original technical, 9 NextGen, 4 Signal Quality, 3 Original/External Catalogue |

---

## 3. Bypass-Prevention Verification

Verified in `packages/core/src/strategy-intelligence-catalogue.spec.ts`, `packages/core/src/e2e-pipeline.spec.ts`, and `apps/worker/src/telegram-launch-simulation.spec.ts`:
- Caller-supplied `qualificationStatus: "QUALIFIED"` **cannot** override `RETIRED`, `INSUFFICIENT_EVIDENCE`, `RESEARCH_RETAINED`, or `SHADOW_ONLY` in `FROZEN_STRATEGY_ELIGIBILITY_REGISTRY`.
- Stale data, invalid R:R or stop distance, duplicate signal IDs, missing Redis authorization, missing `TELEGRAM_DELIVERY_ENABLED="true"`, and `bot_runtime_state.paused=true` all block dispatch.
- AI commentary (`validateAiContextNote`) cannot invent prices or alter strategy eligibility.

---

## 4. Candidate Recommendations (`docs/strategy-qualification/owner-approval-packages/`)

- **`SQ-SWING-4H-DAILY-PULLBACK-V1`:** **`CONTINUE RESEARCH`** (strongest candidate, but fails `m=8` Bonferroni `0.00625` and `MaxDD` hits `20.51%` at 30 bps).
- **`NX-SWING-1D-DONCHIAN-TREND-V1` (`EXP-10`):** **`CONTINUE RESEARCH`** (`SHADOW_ONLY` prospective collection; `1/30` days collected; fails `m=12` Bonferroni and PCG32 CI crosses zero).
- **`SQ-INTRA-1H-VOL-EXP-V1`:** **`CONTINUE RESEARCH` (Low Priority / Watch)** (fails `excl_2024` LOYO, `RANGE` regime, and OOS PF `1.05 < 1.15`).
- **`NX-SWING-1D-PULLBACK-SWING-V1`, `OSS-SWING-1D-ICHIMOKU-CLOUD-V1`, `SQ-SWING-1D-*`, `ORIG-SWING-1D-TSMOM-VOL-TARGET-V1`:** **`CONTINUE RESEARCH`** (insufficient OOS sample).
- **`NX-SWING-4H-EMA-TREND-V1` and all 22 `RETIRED` strategies:** **`REJECT`** for live Telegram publication.
