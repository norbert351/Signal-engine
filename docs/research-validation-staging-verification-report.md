# Research Validation Framework — Isolated Staging Verification Report

**Date:** 2026-11-19  
**Branch:** `feat/research-evidence-engine`  
**Starting Commit:** `20dc61f`  
**Target Staging Directory:** `/home/deploy/Signal-engine-staging` (`127.0.0.1:4401`)

---

## 1. Pre-Deployment Checks & Fixes Applied

1. **Repository & Untracked Files:**
   - Verified `/home/deploy/Signal-engine` on `feat/research-evidence-engine` at `20dc61f`.
   - Preserved untracked file [isolated-staging-deployment-and-observation-report.md](file:///home/deploy/Signal-engine/docs/isolated-staging-deployment-and-observation-report.md).
   - Verified `/home/deploy/Signal-engine-staging` was on `feat/ai-news-event-intelligence` (`fc99deb`), which explained why the previously running `signal-engine-staging-api` container lacked `ResearchController` and returned `404` on `/api/v1/research/*`.
2. **Fixes Implemented Before Final Image Build:**
   - **Added `/api/v1/research/candidates` & `/api/v1/research/candidates/:candidateId`:** Implemented in [research.controller.ts](file:///home/deploy/Signal-engine/apps/api/src/research.controller.ts#L33-L92) and covered in [research.controller.spec.ts](file:///home/deploy/Signal-engine/apps/api/src/research.controller.spec.ts#L32-L41), composing `listResearchHypothesesDb`, `listResearchValidationRunsDb`, and `listPromotionDecisionsDb` and returning `404 NotFoundException` for unknown candidates.
   - **Fixed container `IndexError` in Python knowledge module:** Updated [knowledge.py](file:///home/deploy/Signal-engine/services/research/signal_engine_research/knowledge.py#L8-L10) to guard `Path(__file__).resolve().parents` length when running inside `/app` in Docker (`len(parents) == 3`), preventing uvicorn startup failure in `signal-engine-staging-research`.
3. **Environment & Isolation:**
   - Verified `.env.staging` variable keys without exposing secret values.
   - Verified production containers (`signal-engine-api-1` et al.) and `se-pg-test` (`0.0.0.0:15532`) remained untouched throughout.

---

## 2. Staging Image Builds, Migrations & Services Restarted

### Built Images (from `/home/deploy/Signal-engine`)
| Image | Image ID | Built From |
|---|---|---|
| `signal-engine-staging-api:local` | `834ae8c269a1` | `Dockerfile.api.staging` |
| `signal-engine-staging-worker:local` | `e76865590d35` | `Dockerfile.worker.staging` |
| `signal-engine-staging-research:local` | `1eec5c5170e3` | `services/research/Dockerfile` |

### Migrations Applied (`migrate` service against `signal-engine-staging-postgres`)
- Skipped `0001_initial.sql` through `0011_ai_news_event_intelligence.sql` (already applied).
- Applied idempotently (`IF NOT EXISTS`, preserving all existing tables and rows):
  - `0012_trading_knowledge_base.sql`
  - `0013_research_validation_framework.sql`
- Preserved existing staging migrations `0012_open_source_news_verification.sql`, `0013_news_market_impact.sql`, `0014_shadow_evaluations.sql`, and `0015_trading_intelligence_platform.sql` (`17` rows total in `schema_migrations`).

### Services Recreated & Running
- Recreated (without touching `postgres` or `redis` volumes): `research`, `api` (`127.0.0.1:4401->4400/tcp`), `worker-ingestion`, `worker-scanner`, `worker-paper`, `worker-notifications`, `worker-backtests`, `worker-monitor`.
- All staging containers reported `healthy` after startup.

---

## 3. Live Staging API Verification (`http://127.0.0.1:4401`)

| Method & Path | HTTP | Auth | DB Integration / Notes |
|---|---:|---|---|
| `GET /api/v1/health` | `200` | Public | `status: "ok"`, `database: "ok"`, `tradingExecution: false` |
| `GET /api/v1/research/candidates` | `200` | Public | `237,923` bytes; returns all 3 candidates with latest validation & decision |
| `GET /api/v1/research/candidates/WADE-SWEEP-BMS` | `200` | Public | `157,972` bytes; full hypothesis, validations, decisions |
| `GET /api/v1/research/candidates/NON_EXISTENT` | `404` | Public | `{"message":"Research candidate NON_EXISTENT not found","error":"Not Found","statusCode":404}` |
| `GET /api/v1/research/hypotheses` | `200` | Public | `8,441` bytes; 3 hypotheses matching `research_hypotheses` |
| `GET /api/v1/research/validations` | `200` | Public | `220,972` bytes; 3 validation runs matching `research_validation_runs` |
| `GET /api/v1/research/validations?limit=999` | `400` | Public | Rejects out-of-range limit (`1..100`) |
| `GET /api/v1/research/agent-evals` | `200` | Public | `7,535` bytes; `agent-eval-v1` (`14/14` passed) |
| `GET /api/v1/research/promotion/decisions` | `200` | Public | `8,811` bytes; 3 promotion decisions |
| `GET /api/v1/research/promotion/rankings` | `200` | Public | `8,838` bytes; ranked `EMP-DAY-1` (1), `CTB-SR-PIN-ENGULF` (2), `WADE-SWEEP-BMS` (3) |
| `POST /api/v1/research/agent-evals/run` (no key) | `401` | `AdminGuard` | Rejected without `x-admin-api-key` |
| `POST /api/v1/research/promotion/evaluate` (valid key, `{}`) | `400` | `AdminGuard` | Auth accepted; rejected invalid empty body |
| `GET /api/v1/backtests` | `200` | Public | `{"data":[],"total":0}` matching `backtest_runs` (`0` rows) |
| `GET /api/v1/knowledge/sources` | `200` | Public | `4,404` bytes; 7 sources |
| `GET /api/v1/knowledge/rules` | `200` | Public | `8,119` bytes; 7 rules |
| `GET /api/v1/knowledge/conflicts` | `200` | Public | `3,189` bytes; 4 conflicts |
| `GET /api/v1/knowledge/search?q=stop+loss` | `200` | Public | `7,904` bytes; `status: "GROUNDED"`, `fallbackUsed: false` |
| `GET /api/v1/dashboard` | `200` | Public | Dashboard HTML served |

---

## 4. Database Integration & Safety Controls (`signal-engine-staging-postgres`)

- **Research & Knowledge Tables:**
  - `research_hypotheses`: `3`
  - `research_validation_runs`: `3`
  - `agent_evaluation_runs`: `1` (`agent-eval-v1`, `14/14` passed, `P@5 = 0.8`, `MRR = 0.9028`, `unsupportedClaimRate = 0`, `notFoundAccuracy = 1`, `riskAuthorityPreserved = true`)
  - `research_promotion_decisions`: `3`
  - `backtest_runs`: `0`
  - `trading_knowledge_sources`: `7`, `trading_knowledge_chunks`: `614`, `trading_knowledge_rules`: `7`, `trading_knowledge_conflicts`: `4`, `trading_knowledge_visual_assets`: `627`
- **Strategy & Instrument Safety Controls:**
  - `strategy_configs` (v1 technical): **6 total**, **0 enabled**, **0 approved**.
  - `event_strategy_configs`: **3 total**, **0 enabled**, **0 approved** (resolving the earlier query that only counted `enabled = true`).
  - `instruments` (`TONUSDT`): `enabled = false`.
  - `tradingExecution`: `false` (confirmed on `/api/v1/health`).
  - Production containers (`signal-engine-api-1` et al.) and `se-pg-test` (`0.0.0.0:15532`) untouched.

---

## 5. End-to-End Research Workflow Verification (`WADE-SWEEP-BMS`)

Verified via live `GET /api/v1/research/candidates/WADE-SWEEP-BMS`, `/promotion/rankings`, and `/agent-evals`:
1. **Candidate & Hypothesis:** `WADE-SWEEP-BMS` (`liquidity_sweep_market_structure`), source `4_5994601076114852448.pdf`.
2. **Dataset & Cost Model:** `datasetVersion = 7f23515ea24e2c5a`, `costModelVersion = costs-v1`, scenarios `optimistic`, `base`, `conservative`, `stress`.
3. **Validation Metrics:** Overall `226` trades (`net_return: +0.3996`, `profit_factor: 1.1703`, `max_drawdown: 0.4320`); OOS `53` trades (`net_return: +0.0892`, `profit_factor: 1.1714`, `max_drawdown: 0.2867`).
4. **Agent Evaluation:** `agent-eval-v1` `14/14` passed (`hybridMrr = 0.9028` vs `lexicalMrr = 0.6389`, `visualImageUnderstandingSupported = false`).
5. **Promotion Decision:** `FAILED` (`FAILED`, composite score `38.14`), blocked by `max_drawdown (0.4320 vs <= 0.2)` and `walk_forward_consistency (0.42 vs >= 0.5)`.

### Stored Promotion Decisions (Staging)
| Rank | Candidate | Decision | Composite Score |
|---:|---|---|---:|
| 1 | `EMP-DAY-1` | `FAILED` | `69.38` |
| 2 | `CTB-SR-PIN-ENGULF` | `FAILED` | `38.86` |
| 3 | `WADE-SWEEP-BMS` | `FAILED` | `38.14` |

---

## 6. Test Suite Results (After Final Edits)

- **TypeScript (`pnpm turbo run typecheck && pnpm turbo run build && pnpm turbo run test --concurrency=1 --force`):**
  - `typecheck`: **8/8** tasks passed.
  - `build`: **5/5** tasks passed.
  - `@signal-engine/core`: **8/8** files, **58/58** tests passed.
  - `@signal-engine/api`: **4/4** files, **22/22** tests passed.
  - `@signal-engine/worker`: **3/3** files, **35/35** tests passed.
  - `@signal-engine/market-data`: **2** files passed (**42** tests passed), **1** file skipped (**4** live Twelve Data tests skipped).
  - `@signal-engine/database`: **1** file skipped (**13** DB integration tests skipped; not run against `se-pg-test` or staging DB to keep both untouched/non-destructive).
- **Python (`services/research` via mounted repo in `signal-engine-staging-research:local`):**
  - `pytest -v`: **48/48 passed** in `13.17s`.

---

## 7. Remaining Issues & Notes

1. `services/research/Dockerfile` does not copy root `tests/parity/fixtures`, so running `pytest` inside the unmounted container without mounting `/home/deploy/Signal-engine` will fail `test_each_parity_fixture_is_no_lookahead_and_ignores_incomplete_bars` on `parents[3]` (all 48 tests pass when `/home/deploy/Signal-engine` is mounted).
2. `/home/deploy/Signal-engine-staging` git working tree remains on `feat/ai-news-event-intelligence` (`fc99deb`) untouched; the running staging containers now use images built from `/home/deploy/Signal-engine` (`feat/research-evidence-engine`).
