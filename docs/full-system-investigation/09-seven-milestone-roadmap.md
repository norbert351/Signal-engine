# 09 — Seven-Milestone Roadmap

This roadmap sequences all remediation and hardening work across exactly seven milestones, prioritizing data correctness, signal correctness, outcome correctness, research validity, reliability, security, and user experience.

---

## Milestone 1: Infrastructure and Market Data Reliability
- **Objective:** Make the entire market data foundation reliable, rate-limit safe, gap-aware, and observable without inventing unavailable data.
- **Current Status:** **Partial** (Binance works with basic retry, Twelve Data is credit-guarded, `TONUSDT` disabled in DB, `market-health` endpoint exists; staging has 15/19 stale symbols due to container env).
- **Evidence:** `packages/market-data/src/index.ts`, `validation.ts`, `apps/worker/src/ingestion.ts`, `docker-compose.yml`, `system_health` (`candles: degraded, staleSymbols: 15`).
- **Problems to Solve:** Unthrottled `fetchCandlesRange` pagination (MD-01), missing `provider:binance_usdm` health persistence (MD-02), no mid-series gap repair (MD-03), `TONUSDT` still in `docker-compose.yml` (MD-04), forex missing-candle estimate skipped (MD-05), hardcoded `pricePrecisionFor` drift (MD-06), `marketHealth()` single-timeframe eligibility inflation (MD-07).
- **Missing Capabilities:** Binance `x-mbx-used-weight-1m` pacing, automatic mid-series gap detection/repair, `provider:binance_usdm` health tracking, `XAG_USD` precision in core, multi-timeframe eligibility gating in `marketHealth()`.
- **Required Implementation:** Add inter-page pacing & weight header inspection in `BinanceUsdMProvider`; record `provider:binance_usdm` in `ingestCrypto`; remove `TONUSDT` from `docker-compose.yml`; compute `missingCandlesEstimate` for forex in `assessTimeframeCoverageHealth`; fix `pricePrecisionFor("XAG_USD")`; require HTF+entry timeframe readiness in `marketHealth()`.
- **Dependencies:** None (foundational).
- **Acceptance Criteria:** `TONUSDT` absent from compose defaults; `provider:binance_usdm` persisted on crypto ingestion success/failure; `BinanceUsdMProvider` paces pagination; `marketHealth()` accurately reflects per-timeframe and aggregate eligibility.
- **Automated Tests:** Unit tests for `fetchWithRetry` (429/5xx/418/timeout), `BinanceUsdMProvider` weight pacing, `assessTimeframeCoverageHealth` forex gaps, `pricePrecisionFor("XAG_USD")`, `DashboardController.marketHealth()`.
- **Manual Tests:** Verify `GET /api/v1/dashboard/market-health` and `system_health` table structure.
- **Resource Requirements:** Minimal (unit/integration tests against `se-pg-test`).
- **Risks:** Over-throttling Binance pagination could slow large backfills; keep default inter-page delay small (e.g., 100–200ms) unless weight header > 80%.
- **Deliverables:** Updated `packages/market-data`, `packages/core`, `apps/worker/src/ingestion.ts`, `apps/api/src/dashboard.controller.ts`, `docker-compose.yml`, Milestone 1 report.
- **Definition of Done:** Code implemented, all new & existing tests pass, `pnpm typecheck` & `pnpm build` pass, Milestone 1 report committed.

---

## Milestone 2: Signal Engine and Multi-Timeframe Intelligence
- **Objective:** Ensure deterministic signal generation, risk validation, and multi-timeframe conflict checks work accurately across supported markets and timeframes.
- **Current Status:** **Partial** (6 core + 3 event strategies deterministic; AI non-interference verified; live `processScan` has data-quality, risk-cost, repetition, and conflict gaps).
- **Evidence:** `apps/worker/src/scanner.ts`, `packages/core/src/strategies.ts`, `risk.ts`, `packages/database/src/system-repository.ts`.
- **Problems to Solve:** `processScan` hardcodes `dataQualityState: "HEALTHY"` (SG-01); `assessSignalRisk` rejects tight-stop setups with fixed 16h/20bps defaults (SG-02); BOS/CHoCH repeats up to 7 bars (SG-03); floating-point R:R `1.9999999999999998 < 2` rejection (SG-04); `openSignalConflicts` ignores cross-timeframe conflicts (SG-05); `scanPlans` omits `1d` (SG-06).
- **Missing Capabilities:** Real candle-quality lookup in `processScan`, timeframe-aware holding/cost defaults in `assessSignalRisk`, epsilon-safe R:R comparison, cross-timeframe conflict check, BOS/CHoCH bar-index deduplication.
- **Required Implementation:** Wire real data-quality assessment into `processScan`; add epsilon (`1e-9`) tolerance in `validateSignalLevels`/`validateRisk`; tighten `evaluateMarketStructureContinuation`/`evaluateTrendReversalMomentum` lookback or signal dedupe; add cross-timeframe conflict check option in `openSignalConflicts`; align `scanPlans` with `1d`.
- **Dependencies:** Milestone 1 (data quality & precision).
- **Acceptance Criteria:** Tight-stop setups on `15m`/Forex are not spuriously rejected by 16h funding; floating-point `2.0R` passes; BOS/CHoCH does not fire 7 duplicate signals; `processScan` checks real data quality.
- **Automated Tests:** Unit tests for `strategies.ts` R:R epsilon, BOS/CHoCH non-repetition, `risk.ts` timeframe-aware costs, `scanner.ts` data quality & cross-TF conflict checks.
- **Manual Tests:** Run `tests/parity/compare.mjs` to ensure TS/Python parity remains `PARITY_OK` (6/6).
- **Resource Requirements:** Minimal.
- **Risks:** Tightening BOS/CHoCH lookback could alter parity fixtures—verify parity suite immediately after edit!
- **Deliverables:** Updated `packages/core`, `packages/database`, `apps/worker/src/scanner.ts`, Milestone 2 report.
- **Definition of Done:** All TS tests + parity suite pass, no strategy enabled/approved, Milestone 2 report committed.

---

## Milestone 3: Signal Lifecycle and Hypothetical Performance Tracking
- **Objective:** Make every qualified signal and paper trade accurately measurable and traceable to subsequent market data without silent bias.
- **Current Status:** **Defective** (`trade-outcome.ts` & `shadow-tracker.ts` mostly solid, but `paper-tracker.ts` has 4 critical/high bugs and `scanner.ts` omits `1m` LTF candles).
- **Evidence:** `apps/worker/src/paper-tracker.ts:82-85,112-195`, `apps/worker/src/scanner.ts:593-609`, `packages/core/src/trade-outcome.ts:495-534`.
- **Problems to Solve:** Stuck paper trades past `expiresAt` (OT-01), missed SL after LTF-resolved TP1 on same bar (OT-02), `AMBIGUOUS` polluting paper PnL (OT-03), ignored target gap fills (OT-04), shadow tracker missing `1m` LTF candles (OT-05), LTF partial-hit state mutation before `AMBIGUOUS_INTRABAR` (OT-06), missing LTF candle deduplication (OT-07), `isGapExit` always false on targets (OT-08).
- **Missing Capabilities:** Atomic LTF evaluation before state mutation, `1m` LTF candle loading in `runShadowEvaluationCycle`, clean `AMBIGUOUS_INTRABAR` persistence in `paper-tracker.ts`, expiry check when `bars.length === 0`.
- **Required Implementation:** Fix all 4 `paper-tracker.ts` bugs; pass `1m` LTF candles in `runShadowEvaluationCycle`; deduplicate `lowerTimeframeCandles` and snapshot state before LTF partial-hit fallback in `trade-outcome.ts` & `shadow-tracker.ts`; pass `isGapExit: fill.isGap` on targets.
- **Dependencies:** Milestone 1 (1m candle availability), Milestone 2 (signal generation).
- **Acceptance Criteria:** Zero stuck trades past `expiresAt`; same-bar TP1-then-SL fills both legs; `AMBIGUOUS` never records synthetic `bar.close` PnL; `trade-outcome` & `shadow-tracker` handle duplicate LTF candles cleanly.
- **Automated Tests:** New `apps/worker/src/paper-tracker.spec.ts` covering expiry, gap targets, LTF TP1+SL, `AMBIGUOUS`; expanded `risk-outcome-portfolio.spec.ts` & `shadow-lifecycle.spec.ts`.
- **Manual Tests:** Verify `EXP-08` & `EXP-09` remain untouched (`b62f70677f206c08`, `f97254aabcaeb0b8`).
- **Resource Requirements:** Minimal.
- **Risks:** Changing `paper-tracker.ts` signature or DB columns—keep existing schema (`paper_trades`) intact, use `null` for `exitPrice`/`netReturn` on `AMBIGUOUS`.
- **Deliverables:** Updated `paper-tracker.ts`, `scanner.ts`, `trade-outcome.ts`, `shadow-tracker.ts`, new tests, Milestone 3 report.
- **Definition of Done:** All outcome/paper tests pass, Milestone 3 report committed.

---

## Milestone 4: AI, News and Economic Event Intelligence
- **Objective:** Build reliable, verifiable, non-blocking contextual intelligence around the deterministic signal engine.
- **Current Status:** **Partial** (DeepSeek fallback/cache/audit works; `news-feeds.ts` only polls 4 feeds with mismatched `sourceKey`s; `trading-knowledge.ts` breaks on hyphenated strategy keys).
- **Evidence:** `apps/worker/src/news-feeds.ts`, `packages/core/src/news-intelligence.ts`, `ai-engine.ts`, `deepseek-research.ts`, `trading-knowledge.ts`, `packages/database/src/intelligence-repository.ts`.
- **Problems to Solve:** `sourceKey` mismatch downgrading Fed/ECB/SEC credibility to 55 (AN-01); missing BOE, BOJ, GDELT, Google News, Yahoo, CoinDesk, Cointelegraph feed configs (AN-02); `inputSnapshotId` mismatch in `explainSignalWithDeepSeek` (AN-03); `inputTokens` & unredacted `errorMessage` in `ai-engine.ts` & `persistAiAnalysisRun` (AN-04, AN-05); hyphenated `strategyKey` in `trading-knowledge.ts` (SK-01); hardcoded scratch path in `ingest-knowledge-pack.mjs` (SK-02).
- **Missing Capabilities:** Aligned `sourceKey`s and complete RSS/GDELT feed registry in `news-feeds.ts`, secret redaction in `persistAiAnalysisRun`, hyphen-aware `assessTechnicalSignal`, DB tests for `knowledge-repository.ts`.
- **Required Implementation:** Fix `sourceKey`s (`federal_reserve_rss`, `ecb_press_rss`, `sec_press_rss`); add BOE, BOJ, GDELT, Google News, Yahoo Finance, CoinDesk, Cointelegraph feed definitions to `DEFAULT_PUBLIC_NEWS_FEEDS` & `DEFAULT_NEWS_SOURCES`; fix `inputSnapshotId` consistency, `effectiveInputTokens`, and `redactAuditText` in `persistAiAnalysisRun`; replace `-` with space in `assessTechnicalSignal`; default `ingest-knowledge-pack.mjs` to `research/source-materials/knowledge-pack.json`.
- **Dependencies:** Milestones 1–3.
- **Acceptance Criteria:** Official feeds score `>= 90` credibility; all 12 news sources represented with per-feed outage isolation; no unredacted secrets in `ai_model_runs`; `assessTechnicalSignal` retrieves grounded rules for hyphenated keys.
- **Automated Tests:** Tests for `news-feeds.ts` (`sourceKey` alignment, all feed parsers, future-date rejection), `persistAiAnalysisRun` redaction, `assessTechnicalSignal("market-structure-continuation")`, `knowledge-repository.spec.ts`.
- **Manual Tests:** Offline feed-parsing dry run (no paid API calls).
- **Resource Requirements:** Minimal.
- **Risks:** External RSS feeds may rate-limit or change XML format—ensure per-feed timeout & isolation.
- **Deliverables:** Updated `news-feeds.ts`, `news-intelligence.ts`, `ai-engine.ts`, `deepseek-research.ts`, `intelligence-repository.ts`, `trading-knowledge.ts`, `ingest-knowledge-pack.mjs`, Milestone 4 report.
- **Definition of Done:** All AI, news, and knowledge tests pass, Milestone 4 report committed.

---

## Milestone 5: Quantitative Research and Strategy Qualification
- **Objective:** Establish a scientifically defensible, parity-verified research and promotion gate process without weakening any thresholds.
- **Current Status:** **Working (with gate parity gaps)** (69/69 pytest, 6/6 TS/Py parity, 0/6 core & 0/3 source strategies promoted).
- **Evidence:** `packages/core/src/promotion-gate.ts`, `qualification-engine.ts`, `services/research/signal_engine_research/validation.py`, `backtest.py`, `data_integrity.py`.
- **Problems to Solve:** `promotion-gate.ts` omits `N_eff >= 30`, `crossSymbolConsistent`, `clusterCi95Lower > 0`, and `statisticallySignificantAfterMultipleTesting`, and labels failing low-sample strategies as `INSUFFICIENT_SAMPLE` (QR-01); `validation.py` skips WF ratio & dependence checks (QR-02); Python cost model omits `gapExtraSlippageBps` & liquidity tiers (QR-03); `data_integrity.py` weak dataset hash & non-crypto gap skip (QR-04).
- **Missing Capabilities:** Unified strict promotion gate parity between TS and Python, full-series dataset hash, forex gap validation in Python `data_integrity.py`.
- **Required Implementation:** Enforce `checks.every(c => c.passed)` before `INSUFFICIENT_SAMPLE` and wire `N_eff`/CI/multiple-testing/cross-symbol checks into `promotion-gate.ts` (preserving all existing thresholds); wire WF fold ratio & `compute_dependence_stats` into `validation.py`; add `gapExtraSlippageBps` & liquidity tiers to Python `_cost_components`; hash full candle series and run forex gap checks in `data_integrity.py`.
- **Dependencies:** Milestones 1–3.
- **Acceptance Criteria:** Promotion gates never weaken; `0/6` core strategies still fail honestly; TS & Python parity remains `PARITY_OK` (6/6); `pytest` passes 100%.
- **Automated Tests:** Updated `promotion-gate.spec.ts`, new Python tests for `data_integrity.py` & `validation.py` WF/dependence gates.
- **Manual Tests:** Run `pytest` and `tests/parity/compare.mjs`.
- **Resource Requirements:** Moderate (run pytest sequentially, avoid heavy multi-year sweeps on 17MB free swap).
- **Risks:** Tightening `promotion-gate.ts` could break existing unit test fixtures if mocks omit new fields—make new checks opt-in/default-safe when optional fields are absent or update fixtures cleanly.
- **Deliverables:** Updated `promotion-gate.ts`, `validation.py`, `backtest.py`, `data_integrity.py`, tests, Milestone 5 report.
- **Definition of Done:** `pytest`, `core` tests, and parity suite pass, Milestone 5 report committed.

---

## Milestone 6: Dashboard, Alerts and User Experience
- **Objective:** Make all platform intelligence, market health, worker status, and signal lifecycles accurate, responsive, and cleanly exposed via API and UI.
- **Current Status:** **Partial** (10 views exist, but `latestCloseTime` is broken, Signal Explorer shows `1–0` on empty, View 10 untested in Playwright, CORS blocks `x-dashboard-token`).
- **Evidence:** `apps/api/src/dashboard.controller.ts:537-544`, `dashboard.ui.ts:241-265,350,438-447,550`, `main.ts:22`, `tests/browser/dashboard.spec.mjs`.
- **Problems to Solve:** `latest` vs `latestCloseTime` bug (DA-01); CORS `allowedHeaders` (DA-02); empty-state pagination `1–0` & missing Signal Explorer filters (DA-03); Signal Detail / Market Intelligence snapshot key mismatches (DA-04); stale `#ai-mode-badge` (DA-05); View 10 (`scanner`) & responsive checks missing in Playwright (DA-07); OpenAPI docs incomplete.
- **Missing Capabilities:** Accurate `latestCloseTime` mapping, clean `0–0` empty pagination, Signal Explorer filter controls, View 10 browser acceptance, complete OpenAPI route list.
- **Required Implementation:** Fix `latest` -> `latestCloseTime` in `dashboard.controller.ts` & `dashboard.ui.ts`; add `x-dashboard-token` & `authorization` to CORS `allowedHeaders`; fix `0–0` pagination & add symbol/lifecycle/regime filters in `dashboard.ui.ts`; align `renderIntelligence` (`regimeV2`) & `renderSignalDetail` snapshot keys; update `#ai-mode-badge` globally; add View 10 (`scanner`) to `tests/browser/dashboard.spec.mjs`; document dashboard/research routes in `docs.controller.ts`.
- **Dependencies:** Milestones 1–5.
- **Acceptance Criteria:** `liveMarkets()` & `overview()` return non-null `latestCloseTime`; empty Signal Explorer shows `0 total`; Playwright passes across all 4 viewports (`1440x900`, `1366x768`, `768x1024`, `390x844`) including View 10 against an isolated test API instance.
- **Automated Tests:** Updated `dashboard.controller.spec.ts`, `tests/browser/dashboard.spec.mjs`.
- **Manual Tests:** Inspect Playwright screenshots or DOM assertions across all 4 viewports.
- **Resource Requirements:** Moderate (Chromium headless for Playwright—run against isolated API process, not staging/prod).
- **Risks:** Launching Chromium on 17MB free swap—close other heavy processes, run single-worker Playwright.
- **Deliverables:** Updated `apps/api/src/*`, `tests/browser/dashboard.spec.mjs`, Milestone 6 report.
- **Definition of Done:** API & Playwright tests pass on all 4 viewports with 0 console/HTTP errors, Milestone 6 report committed.

---

## Milestone 7: Integrated Operations, Security and Production Readiness
- **Objective:** Harden worker/API security & reliability, verify backup/restore and failure recovery, assess EXP-08/EXP-09, and issue an evidence-based readiness verdict.
- **Current Status:** **Partial** (Security headers & guards good, but `RateLimitGuard` trusts `x-forwarded-for`, `scanner`/`intelligence` worker health has blind spots, `test-backup-restore-drill.sh` is stale, host swap is 17MB free).
- **Evidence:** `apps/worker/src/main.ts`, `monitoring.ts`, `queues.ts`, `apps/api/src/rate-limit.guard.ts`, `dashboard.guard.ts`, `scripts/test-backup-restore-drill.sh`, `/tmp/exp08-forward-shadow.log`.
- **Problems to Solve:** `scanner` dual-worker `state.worker` overwrite (WK-01); `intelligence` worker heartbeat & `EXPECTED_WORKERS` blind spot (WK-02); base queues lack retry/backoff & failed-job alerting (WK-03); `emitAlert` lacks Telegram opt-in gate & `telegram.ts` unescaped HTML (WK-05); `RateLimitGuard` `x-forwarded-for` spoofing (SE-01); `test-backup-restore-drill.sh` stale migration count (SE-02); `DashboardGuard` fail-open warning/tests (SE-03); host swap exhaustion & EXP-08 stall (SE-05).
- **Missing Capabilities:** Aggregate worker health for multi-worker roles, failed-job degraded status in `checkQueuesAndBacktests`, trusted-proxy `RateLimitGuard`, updated backup-restore drill script, operational runbooks & readiness report.
- **Required Implementation:** Fix `scanner` & `intelligence` worker state tracking in `apps/worker/src/main.ts`; add `defaultJobOptions` on base queues & `totalFailedJobs > 0` degraded check in `monitoring.ts`; escape HTML in `enqueuePrivateTestNotification`; gate `emitAlert` Telegram with `TELEGRAM_SYSTEM_ALERTS_ENABLED` (default `true` only if authorized, or explicit opt-in); harden `RateLimitGuard` (`TRUST_PROXY`); update `scripts/test-backup-restore-drill.sh` for 20 migrations; write `docs/FINAL-SYSTEM-READINESS-REPORT.md`.
- **Dependencies:** Milestones 1–6.
- **Acceptance Criteria:** Full build, typecheck, unit, integration, Python, parity, and browser tests pass after final edit; security & worker recovery tests pass; readiness verdict (`READY FOR OWNER REVIEW` / `READY WITH LIMITATIONS` / `NOT READY`) is strictly evidence-based.
- **Automated Tests:** `operational.spec.ts` (worker lifecycle/shutdown/queue failures), `operational-security.spec.ts` (`DashboardGuard`, `RateLimitGuard`, CORS), full monorepo + Python + parity + Playwright suites.
- **Manual Tests:** Verify `EXP-08` & `EXP-09` hashes/states, `tradingExecution=false`, `0/6` strategies enabled, clean `git status`.
- **Resource Requirements:** Careful sequencing to stay within 7.8GB RAM / 17MB free swap.
- **Risks:** Host swap pressure (`17 MiB` free) cannot be fixed by code alone without owner-level host action (or EXP-08 preflight patch authorization).
- **Deliverables:** Worker & security fixes, Milestone 7 report, `docs/FINAL-SYSTEM-READINESS-REPORT.md`.
- **Definition of Done:** All 7 milestone reports + `FINAL-SYSTEM-READINESS-REPORT.md` complete, all tests verified after final edit, clean git tree (preserving untracked verification report).
