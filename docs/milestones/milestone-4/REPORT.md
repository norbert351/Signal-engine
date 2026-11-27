# Milestone 4 Report — AI, News and Economic Event Intelligence

**Date (UTC):** `2026-11-27T23:24Z`  
**Status:** **Completed**  
**Acceptance Verdict:** **PASSED**

---

## 1. Starting State
- `apps/worker/src/news-feeds.ts` only polled 4 RSS feeds and used `sourceKey`s (`federal_reserve`, `ecb`, `sec_press`) that did not match `DEFAULT_NEWS_SOURCES` (`federal_reserve_rss`, `ecb_press_rss`, `sec_press_rss`), downgrading official central bank/SEC news to credibility `55`.
- BOE, BOJ, GDELT, Google News, Yahoo Finance, CoinDesk, and Cointelegraph had no feed definitions.
- `ai-engine.ts` logged estimated `inputTokens` instead of `effectiveInputTokens` and unredacted `errorMessage`; `persistAiAnalysisRun` skipped `redactAuditText`.
- `DashboardController.explainSignal` persisted `inputSnapshotId` without the `:${signalId}` suffix used in `outputPayload`.
- `TradingKnowledgeService.assessTechnicalSignal` left hyphens in `strategyKey`, breaking lexical matching; `ingest-knowledge-pack.mjs` defaulted to an ephemeral scratch path.

## 2. Work Completed
- Aligned `sourceKey`s in `news-feeds.ts` and expanded `DEFAULT_PUBLIC_NEWS_FEEDS` + `DEFAULT_NEWS_SOURCES` to 11 public feeds (Federal Reserve, ECB, BOE, BOJ, SEC, Binance, GDELT, Google News, Yahoo Finance, CoinDesk, Cointelegraph).
- Fixed `redactSensitiveText(error.message)` and `inputTokens: effectiveInputTokens` in `ai-engine.ts` (exported `redactSensitiveText` from `deepseek-research.ts`).
- Added `redactAuditText` to `errorMessage` and `validation.notes` in `persistAiAnalysisRun` (`packages/database/src/intelligence-repository.ts`).
- Aligned `inputSnapshotId` in `apps/api/src/dashboard.controller.ts`.
- Fixed hyphen tokenization in `assessTechnicalSignal` (`strategyKey.replace(/[_-]+/g, " ")`) and broadened `verifyGroundedCitations` regex in `packages/core/src/trading-knowledge.ts`.
- Updated `scripts/ingest-knowledge-pack.mjs` default `RAW_PATH` to `research/source-materials/knowledge-pack.json`.
- Added unit tests in `apps/worker/src/intelligence-worker.spec.ts` and `packages/core/src/trading-knowledge.spec.ts`.

## 3. Files Changed
- `apps/worker/src/news-feeds.ts`, `apps/worker/src/intelligence-worker.spec.ts`
- `packages/core/src/news-intelligence.ts`, `ai-engine.ts`, `deepseek-research.ts`, `trading-knowledge.ts`, `trading-knowledge.spec.ts`
- `packages/database/src/intelligence-repository.ts`
- `apps/api/src/dashboard.controller.ts`
- `scripts/ingest-knowledge-pack.mjs`

## 4. Database Changes
- None.

## 5. Tests Run & Results
- `pnpm build`: **5/5 tasks passed**
- `pnpm typecheck`: **8/8 tasks passed**
- `pnpm --filter @signal-engine/core test -- --run`: **24 files passed** (incl. new hyphenated `assessTechnicalSignal` test)
- `pnpm --filter @signal-engine/worker test -- --run`: **5 files, 47/47 tests passed**
- `pnpm --filter @signal-engine/api test -- --run`: **6 files, 37/37 tests passed**

## 6. Outstanding Problems & Known Limitations
- All 9 intelligence queues remain disabled by default unless explicitly opted in.
- DeepSeek API calls remain optional and fall back deterministically when credentials are absent.

## 7. Resource Impact
- Negligible.
