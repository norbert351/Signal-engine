# 06 — AI and News Intelligence Acceptance (Phase G)

**Date (UTC):** `2026-11-27T23:39Z`

---

## 1. DeepSeek & AI Provider Acceptance

- **5-State Provider Lifecycle (`packages/core/src/ai-engine.ts`):** `awaiting_credentials`, `configured_unverified`, `verified`, `unavailable`, `disabled` verified via `intelligence.spec.ts` (13/13) and `deepseek-research.spec.ts` (4/4).
- **Cache, Singleflight & Audit:** `DashboardController` caches by SHA-256 snapshot fingerprint, coalesces concurrent requests via singleflight maps, and persists `ai_model_runs` (`197` runs observed in staging DB).
- **Token/Cost Accounting & Redaction:** `effectiveInputTokens` logged accurately; `redactSensitiveText` / `redactAuditText` scrub API keys, DB URLs, and Telegram tokens from `errorMessage` and `validation.notes`.
- **Fallback & Non-Blocking:** Malformed JSON, timeouts (12s), circuit breaker (3 failures / 60s), and missing credentials all fall back deterministically without blocking signal generation.

---

## 2. News & Knowledge Acceptance

- **11 Public Feeds Configured (`apps/worker/src/news-feeds.ts` & `DEFAULT_NEWS_SOURCES`):** Federal Reserve (`98`), ECB (`98`), BOE (`97`), BOJ (`97`), SEC (`97`), Binance (`92`), Yahoo Finance (`80`), CoinDesk (`80`), GDELT (`76`), Cointelegraph (`75`), Google News (`74`).
- **XML Parsing, Timezone & Future Leakage:** `parseFeedXml` parses RSS2 & Atom, normalizes timestamps to UTC, rejects invalid/future-dated items (`> nowMs + 5m`), and isolates per-feed HTTP errors (`intelligence-worker.spec.ts` 5/5 passed).
- **Deduplication & Corroboration:** `NewsDeduplicationService` detects exact content hashes, title fingerprints, and opposing-polarity conflicts.
- **Knowledge Grounding (`packages/core/src/trading-knowledge.ts`):** 7 sources / 614 chunks / 7 rules / 4 conflicts verified; hyphenated `strategyKey` tokenization fixed (`trading-knowledge.spec.ts` 7/7 passed).
