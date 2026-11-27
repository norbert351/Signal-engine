# 06 — AI & News Intelligence Improvements

**Date (UTC):** `2026-11-27T23:20Z`

---

## 1. AI Market Research Integration (`apps/api/src/dashboard.controller.ts`)

- Connected `runMarketResearchAiAnalysis()` into `GET /api/v1/dashboard/market-intelligence`.
- **Reliability & Audit Controls:**
  - Deterministic SHA-256 `fingerprint` + `MARKET_RESEARCH_PROMPT_VERSION` (`mkt-intel-ai-v1`) snapshot keying.
  - DB cache lookup via `findCachedAiModelRun(taskKey, expectedSnapshotId, MARKET_RESEARCH_PROMPT_VERSION)` before invoking DeepSeek.
  - In-process singleflight coalescing (`inFlightMarketResearch`) + PostgreSQL advisory-lock deduplication (`persistSignalAiRun`).
  - Automatic deterministic fallback (`buildDeterministicMarketResearchFallback`) when `DEEPSEEK_API_KEY` is absent or DeepSeek fails, clearly tagged with `usedFallback: true` and `providerKey: "deterministic_fallback"`.
  - AI never overrides deterministic signal calculations, risk validation, or strategy eligibility.

---

## 2. Public News Feed Polling Adapter (`apps/worker/src/news-feeds.ts`, `apps/worker/src/intelligence-worker.ts`)

- Implemented `parseFeedXml()` and `fetchPublicNewsFeeds()` supporting RSS 2.0 and Atom XML feeds for official public sources (`federal_reserve`, `ecb`, `sec_press`, `binance_announcements`).
- **Safety & Reliability:**
  - Bounded `AbortSignal.timeout(8000)` per feed.
  - XML entity decoding and HTML tag stripping.
  - Publication timestamp validation rejecting invalid or future-dated (`> 5m` skew) items.
  - Per-feed error isolation so one failing source does not abort sibling feeds.
  - Wired into `news-ingestion` queue handler in `apps/worker/src/intelligence-worker.ts` (`poll-feeds` job) feeding `processRawNewsBatch()` for deduplication and credibility scoring.
