# 05 — AI and News Intelligence Audit (Area E)

**Files Audited:**
- `packages/core/src/deepseek-research.ts`, `ai-engine.ts`, `news-intelligence.ts`
- `packages/database/src/intelligence-repository.ts`
- `apps/worker/src/news-feeds.ts`, `intelligence-worker.ts`
- `apps/api/src/dashboard.controller.ts`

---

## 1. What Is Working

1. **DeepSeek Safety & Reliability:** `runMarketResearchAiAnalysis` (`deepseek-research.ts:142-277`) enforces token (`4000`) and cost (`$0.05`) budgets, 12s timeout, 3-failure 60s circuit breaker, strict JSON schema validation, secret redaction, and deterministic fallback.
2. **5-State Provider Health:** `resolveAiProviderStatus` (`ai-engine.ts:39-51`) cleanly distinguishes `awaiting_credentials`, `configured_unverified`, `verified`, `unavailable`, and `disabled`.
3. **Cache, Singleflight & Advisory Boundary:** `DashboardController` (`dashboard.controller.ts:642-749,792-928`) caches by SHA-256 snapshot fingerprint, deduplicates concurrent calls via singleflight maps, persists `ai_model_runs` with advisory locks, and never allows AI to modify signal levels.
4. **Non-Blocking Guarantee:** All 9 intelligence queues are disabled by default; `AiProviderRegistry.runLayer2Analysis` falls back to `AdvancedReasoningLayer.synthesize` on any failure.

---

## 2. Defects & Gaps Found

| ID | Severity | Location | Finding |
|---|---|---|---|
| AN-01 | **High** | `apps/worker/src/news-feeds.ts:11-24` vs `packages/core/src/news-intelligence.ts:208-238` | **`sourceKey` Mismatch:** `news-feeds.ts` uses `"federal_reserve"`, `"ecb"`, `"sec_press"`, whereas `DEFAULT_NEWS_SOURCES` registers `"federal_reserve_rss"`, `"ecb_press_rss"`, `"sec_press_rss"`. `registry.getSource(raw.sourceKey)` returns `undefined`, downgrading official central bank/SEC news to credibility `55` (`"community_unverified"`) instead of `97–98` (`"official_primary"`). |
| AN-02 | **High** | `apps/worker/src/news-feeds.ts:9-30` | **Missing News Sources:** Only 4 RSS feeds are implemented (`federal_reserve`, `ecb`, `sec_press`, `binance_announcements`). **BOE, BOJ, GDELT, Google News, Yahoo Finance, CoinDesk, and Cointelegraph** have no feed adapters/definitions. |
| AN-03 | **Medium** | `apps/api/src/dashboard.controller.ts:813,856,896` vs `deepseek-research.ts:307` | **`inputSnapshotId` Mismatch:** `explainSignalWithDeepSeek` appends `:${input.signalId}` to `outputPayload.input_snapshot_id`, while `dashboard.controller.ts:896` persists `inputSnapshot.inputSnapshotId` without the suffix. |
| AN-04 | **Medium** | `packages/core/src/ai-engine.ts:707,727,744` | `runRecord.inputTokens` logs the rough `char/4` estimate instead of `effectiveInputTokens` (`actualInputTokens ?? inputTokens`), and `error.message` at line 707 is not passed through `redactSensitiveText`. |
| AN-05 | **Medium** | `packages/database/src/intelligence-repository.ts:785-884` | `persistAiAnalysisRun` (called by `intelligence-worker.ts:85`) persists `errorMessage` and `validation.notes` without calling `redactAuditText` (unlike `persistSignalAiRun`). |
| AN-06 | **Low** | `packages/core/src/news-intelligence.ts:707-708` | `RssFeedParser` silently falls back to `collectedAt` when `pubDate` is missing/unparseable (unlike `news-feeds.ts:80-82` which rejects invalid/future dates). |

---

## 3. Missing Tests

- `apps/worker/src/news-feeds.ts` tests for `sourceKey` alignment with `DEFAULT_NEWS_SOURCES`, XML parsing, and future-timestamp rejection.
- `persistAiAnalysisRun` secret-redaction test.
- `AiProviderRegistry.runLayer2Analysis` actual `inputTokens` logging test.
