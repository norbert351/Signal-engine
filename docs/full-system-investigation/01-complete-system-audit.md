# 01 — Complete System Audit

**Date (UTC):** `2026-11-27T23:08Z`  
**HEAD Commit:** `3966ba6`

---

## 1. Platform Architecture Summary

Signal Engine is a `pnpm` + Turborepo monorepo with 5 TypeScript workspaces (`@signal-engine/core`, `@signal-engine/database`, `@signal-engine/market-data`, `@signal-engine/api`, `@signal-engine/worker`) and 1 Python FastAPI quantitative research service (`services/research`).

| Layer | Package / App | Actual Status | Key Findings |
|---|---|---|---|
| **Market Data** | `packages/market-data`, `apps/worker/src/ingestion.ts`, `backfill.ts` | **Partial** | Binance USD-M works with retry/backoff, but lacks `x-mbx-used-weight-1m` throttling, `provider:binance_usdm` health persistence, and mid-series gap repair. `docker-compose.yml` still lists `TONUSDT`. Forex `assessTimeframeCoverageHealth` skips missing-candle estimates. |
| **Signal Engine** | `packages/core/src/strategies.ts`, `risk.ts`, `apps/worker/src/scanner.ts` | **Partial** | Deterministic levels & AI non-interference hold. However, `scanner.ts` hardcodes `dataQualityState: "HEALTHY"`, `risk.ts` rejects tight-stop setups via 16h/20bps defaults, `strategies.ts` repeats BOS/CHoCH signals up to 7 bars, and `openSignalConflicts` ignores cross-timeframe conflicts. |
| **Outcome Tracking** | `packages/core/src/trade-outcome.ts`, `shadow-tracker.ts`, `apps/worker/src/paper-tracker.ts` | **Defective** | `paper-tracker.ts` can get stuck open past `expiresAt`, ignores target gap fills, misses SL after LTF-resolved TP1 on the same bar, and pollutes `paper_trades` PnL on `AMBIGUOUS`. `scanner.ts` shadow cycle never passes `1m` LTF candles. |
| **Quant Research** | `services/research/`, `packages/core/src/promotion-gate.ts`, `qualification-engine.ts` | **Working (Gaps)** | 69/69 pytest + 6/6 TS/Py parity pass. 0/6 core & 0/3 source strategies pass promotion gates. Gaps: `validation.py` skips WF ratio & dependence checks; `promotion-gate.ts` omits `N_eff`, `clusterCi95Lower`, and multiple-testing gates; `screener.py` diverges from `strategies.py`. |
| **AI & News** | `packages/core/src/deepseek-research.ts`, `ai-engine.ts`, `news-intelligence.ts`, `apps/worker/src/news-feeds.ts` | **Partial** | DeepSeek caching, singleflight, circuit breaker, and fallback work. However, `news-feeds.ts` only polls 4 of 12 requested sources (missing BOE, BOJ, GDELT, Google News, Yahoo, CoinDesk, Cointelegraph) and uses mismatched `sourceKey`s, downgrading Fed/ECB/SEC credibility to 55. |
| **Workers & Queues** | `apps/worker/src/main.ts`, `queues.ts`, `monitoring.ts`, `telegram.ts`, `intelligence-worker.ts` | **Partial** | 9 intelligence queues safely disabled by default; Telegram guards intact. Gaps: `scanner` dual-worker overwrites `state.worker`; `intelligence` heartbeat only tracks `workers[0]`; base queues lack default retry/backoff; no DLQ/alerting on failed BullMQ jobs; `emitAlert` lacks Telegram opt-in gate. |
| **Dashboard & API** | `apps/api/src/dashboard.controller.ts`, `dashboard.ui.ts`, `docs.controller.ts` | **Partial** | `liveMarkets()` and `renderOverview()` read `latestCloseTime` instead of `latest` (always `null`/`—`). Signal Explorer shows `1–0` on empty results. View 10 (`scanner`) untested in Playwright. OpenAPI docs omit `/dashboard/*`, `/analytics/*`, `/research/*`. |
| **Security & Ops** | `apps/api/src/*.guard.ts`, `security.ts`, `main.ts`, `scripts/test-backup-restore-drill.sh` | **Partial** | Guards use SHA-256 + `timingSafeEqual`; `SafeExceptionFilter` redacts secrets; non-root Dockerfiles. Gaps: CORS `allowedHeaders` omits `x-dashboard-token` & `authorization`; `RateLimitGuard` trusts spoofable `x-forwarded-for`; `DashboardGuard` fails open if token unset; backup drill script hardcodes 11 migrations (20 exist). |
| **Source Knowledge** | `packages/core/src/trading-knowledge.ts`, `packages/database/src/knowledge-repository.ts` | **Partial** | 7 sources, 614 chunks, 7 rules, 4 conflicts ingested. `assessTechnicalSignal` leaves hyphens in `strategyKey` breaking tokenization; `ingest-knowledge-pack.mjs` points to an ephemeral scratch path; `knowledge-repository.ts` has 0 tests. |

---

## 2. Safety & Restriction Compliance

- `tradingExecution=false` verified on both staging and production `/api/v1/health` and in API controllers.
- `autoApproveAllowed=false`; all 6 core strategies and 3 event strategies in `strategy_configs` / `event_strategy_configs` are `enabled=false, approved=false`.
- `TONUSDT` is `enabled=false, available=false` in staging DB.
- 9 intelligence queues disabled by default (`resolveIntelligenceWorkerConfig`).
- `EXP-08-FORWARD-SHADOW-V1` (`b62f70677f206c08`) and `EXP-09-HTF-A2-BFG-SHADOW-V1` (`f97254aabcaeb0b8`) untouched.
