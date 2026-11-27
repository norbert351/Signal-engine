# 08 — Security & Operational Reliability

**Date (UTC):** `2026-11-27T23:20Z`

---

## 1. Security & Isolation Verification

- **Read-Only Exchange Posture:** `tradingExecution=false` enforced in all API controllers and dashboard views; no exchange trading credentials or wallet connections exist.
- **Secret Redaction:** `SafeExceptionFilter` (`apps/api/src/security.ts`), `redactSecrets` (`packages/market-data/src/twelve-data.ts`), and `redactSensitiveText` (`packages/core/src/deepseek-research.ts`) strip API keys, bot tokens, and DB passwords from errors and persisted audit logs.
- **Auth & Rate Limiting:** `DashboardGuard` (timing-safe SHA-256 token comparison), `AdminGuard`, `RateLimitGuard`, and `securityHeadersMiddleware` (`nosniff`, `DENY`, `no-referrer`, `no-store`) remain active.
- **Failure Isolation:**
  - `DashboardController.overview()` degrades gracefully if individual DB queries fail (`databaseAvailable`, `degradedReasons`).
  - `runMarketResearchAiAnalysis()` and `explainSignalWithDeepSeek()` fall back deterministically if DeepSeek is unconfigured or unavailable, never blocking deterministic signal analysis.
  - `fetchPublicNewsFeeds()` isolates per-feed HTTP/network errors.
  - `intelligence-worker.ts` isolates queue failures per worker and remains opt-in (`ENABLE_INTELLIGENCE_WORKER=true` or `WORKER_ROLE=intelligence`).
- **Resource Constraints:** No heavyweight dependencies added; `marketDataCoverageSummary()` uses SQL aggregate queries instead of loading raw candle rows into API memory.
