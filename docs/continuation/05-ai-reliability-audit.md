# 05 — AI Reliability & Audit System Review

**Date (UTC):** `2026-11-27T18:00Z`  
**Branch:** `ops/final-deployment-signoff`

---

## 1. Scope Reviewed

- `packages/database/src/intelligence-repository.ts`
- `packages/core/src/deepseek-research.ts`
- `apps/api/src/dashboard.controller.ts`
- `apps/api/src/dashboard.ui.ts`
- `apps/api/src/dashboard.controller.spec.ts`
- `apps/api/src/platform-acceptance.spec.ts`
- `packages/database/src/system-repository.spec.ts`

---

## 2. Findings & Defects Fixed

1. **Snapshot-Versioned Cache Keys (`apps/api/src/dashboard.controller.ts`)**
   - **Finding:** `expectedSnapshotId` was previously `${baseSnapshotId}:${shadow.id}` without hashing signal fields (`preservedLevels`, `regime`, `mtfBias`, `costedRewardRisk`, `contradictorySignals`, `eventKey`) or `MARKET_RESEARCH_PROMPT_VERSION`. If a signal snapshot or prompt version changed while `baseSnapshotId` fell back to `shadow.evaluationKey`, a stale cached explanation could be returned.
   - **Fix:** Added a deterministic SHA-256 `snapshotFingerprint` over `baseSnapshotId`, signal identity, `preservedLevels`, `regime`, `mtfBias`, `costedRewardRisk`, `contradictorySignals`, `eventKey`, and `MARKET_RESEARCH_PROMPT_VERSION`. `expectedSnapshotId` is now `${baseSnapshotId}:${shadow.id}:${MARKET_RESEARCH_PROMPT_VERSION}:${snapshotFingerprint}`.
   - **Fix in `findCachedAiModelRun` (`packages/database/src/intelligence-repository.ts`):** Replaced `.limit(5)` + JS `.find()` with SQL filtering on `taskKey`, optional `promptVersion`, and `inputSnapshot->>'inputSnapshotId' = inputSnapshotId`.

2. **Concurrent Request Deduplication (`dashboard.controller.ts` & `intelligence-repository.ts`)**
   - **Finding:** Concurrent `GET /dashboard/signals/:key` requests on a cache miss could both invoke `explainSignalWithDeepSeek()` and both call `persistSignalAiRun()`, creating duplicate `ai_model_runs` / `ai_validation_results` rows and double-counting `ai_usage_records`.
   - **Fix:** Added an in-process singleflight `inFlightExplanations` map keyed by `${taskKey}:${expectedSnapshotId}` in `DashboardController`, plus a transaction-scoped PostgreSQL advisory lock (`pg_advisory_xact_lock(hashtext(...))`) and existence check inside `persistSignalAiRun()` so concurrent requests cannot create duplicate audit rows or double-count costs.

3. **Cached Metadata, Deterministic Level Preservation & Fallbacks**
   - **Verified & Hardened:** Cached hits return `cached: true` without calling `persistSignalAiRun()`, preserving `model`, `prompt_version`, `validationPassed`, `inputTokens`, `outputTokens`, `estimatedCostUsd`, and `durationMs`.
   - **Deterministic Levels:** `preservedLevels` (`entry`, `stopLoss`, `targets`) is always constructed from `shadow.preservedLevels`, never from `outputPayload`.
   - **Fallback Status:** Failed or fallback runs record `validationStatus: "downgraded"` (when `validationPassed` and `usedFallback`) or `"rejected"`, and `"validated"` for live validated runs.

4. **Secret Redaction in Audit Logs (`deepseek-research.ts` & `intelligence-repository.ts`)**
   - **Fix:** Added `redactSensitiveText()` / `redactAuditText()` to strip `Bearer ...`, `sk-...`, query `apikey`/`token`/`secret`/`password` parameters, and URI credentials from `errorMessage` and `validation.notes` before persistence.

5. **Overview Telemetry DB Failure Handling (`apps/api/src/dashboard.controller.ts`)**
   - **Finding:** `overview()` had 12 `safeDb` calls (now 13 with `aiProviders`) while `databaseAvailable` checked `dbErrors.length < 11`.
   - **Fix:** Updated `databaseAvailable` to `dbErrors.length < 13` matching all 13 `safeDb` calls, while `summarizeAiModelRuns()` failures degrade cleanly (`degraded: true`, `degradedReasons` includes `"aiRuns"`, `auditSummary: null`).

---

## 3. Verification

- Added unit and integration assertions in `apps/api/src/dashboard.controller.spec.ts`, `packages/core/src/deepseek-research.spec.ts`, and `packages/database/src/system-repository.spec.ts` covering snapshot cache invalidation, concurrent singleflight & DB advisory-lock deduplication, cached metadata preservation, deterministic level immutability, and secret redaction.
