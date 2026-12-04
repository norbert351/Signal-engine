# Signal Engine — Strategy Selection & Eligibility Integrity Report

**Date (UTC):** `2026-12-04`
**Commit:** `d217c6f` (`fix(eligibility): enforce fail-closed registry resolution for unknown or malformed strategies`)

---

## 1. Closed Audit Finding (Medium -> Resolved)

- **Previous Finding:** `resolveAuthoritativeQualificationStatus` in `packages/core/src/strategy-selection-engine.ts` fell back to `callerStatus` when `strategyId` was absent from `FROZEN_STRATEGY_ELIGIBILITY_REGISTRY`.
- **Remediation Implemented:**
  1. Unregistered, empty, whitespace, prototype-key (`__proto__`), or unrecognized-status strategy IDs **always fail closed** to `"INSUFFICIENT_EVIDENCE"` regardless of `callerStatus`.
  2. Added DB `event_strategy_configs` aliases (`pre-event-positioning`, `post-event-momentum`, `post-event-reversal`) to `FROZEN_STRATEGY_ELIGIBILITY_REGISTRY` as `"INSUFFICIENT_EVIDENCE"`.
  3. Added fail-closed checks in `selectActionableSignal` for `evidenceComplete === false` (`INCOMPLETE_EVIDENCE_RECORD`), `evidenceStale === true` (`STALE_EVIDENCE`), malformed `configHash` (`MALFORMED_CONFIG_HASH`), and `configHash !== expectedConfigHash` (`CONFIG_HASH_MISMATCH`).
  4. Updated `evaluateCatalogueStrategyAtBar(..., "LIVE_SELECTION")` in `packages/core/src/strategy-intelligence-catalogue.ts` to call `resolveAuthoritativeQualificationStatus` directly.
  5. Added unit tests in `packages/core/src/strategy-selection-engine.spec.ts` and updated `packages/core/src/strategy-intelligence-catalogue.spec.ts` (`39` files, `207/207` core tests passing).

---

## 2. Authoritative Registry Invariants

- **Total Registered Entries:** `37` (`0` `QUALIFIED`).
- **Default Selection Decision:** `NO_TRADE`.
- **AI Isolation:** Optional `DeepSeek` contextual commentary remains strictly separated from deterministic selection, levels, and qualification (`validateAiContextNote` + `autoApproveAllowed: false`).
- **Telegram-First Architecture:** No web dashboard expansion; public Telegram delivery remains paused (`paused = true`, `TELEGRAM_DELIVERY_ENABLED` unset).
