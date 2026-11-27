# 09 — Test and Validation Results

**Date (UTC):** `2026-11-27T23:25Z`  
**Branch:** `ops/final-deployment-signoff`

---

## 1. Automated Verification Matrix

| Suite | Command | Result |
|---|---|---|
| Workspace Build | `pnpm build` | **5/5 tasks passed** (`core`, `market-data`, `database`, `worker`, `api`) |
| Workspace Typecheck | `pnpm typecheck` | **8/8 tasks passed** |
| Full Monorepo Tests (incl. DB Integration) | `TEST_DATABASE_URL="postgresql://test:test@127.0.0.1:15532/signal_test" pnpm test -- --run` | **8/8 tasks passed** (`api` 6 files / 37 tests, `worker` 4 files, `database` 1 file / 14 integration tests, `market-data`, `core`) |
| Python Research Suite | `services/research/.venv/bin/pytest services/research/tests -q` | **69/69 tests passed** (verified on unchanged Python research codebase) |

---

## 2. New Unit & Integration Tests Added

1. `packages/market-data/src/providers.spec.ts`:
   - `assessTimeframeCoverageHealth` coverage, missing candle estimate, and `TONUSDT_DISABLED` block.
2. `apps/worker/src/paper-math.spec.ts`:
   - `resolvePaperBarOrder` recording `AMBIGUOUS` when stop and target are both hit without LTF candles, and resolving `TARGET_FIRST` / `STOP_FIRST` using chronological `1m` LTF candles.
3. `apps/worker/src/intelligence-worker.spec.ts`:
   - `parseFeedXml` and `fetchPublicNewsFeeds` RSS/Atom parsing, future-dated timestamp rejection, and per-feed HTTP error isolation.
4. `apps/api/src/dashboard.controller.spec.ts`:
   - `DashboardController.marketHealth()` verifying `eligibleCount`, `TONUSDT` exclusion, and `marketDataCoverageSummary` integration.
   - `DashboardController.marketIntelligence("BTCUSDT")` verifying `aiAnalysis` deterministic fallback integration.

---

## 3. Skipped / Not Run

- **Live Twelve Data Forex Ingestion Tests (`twelve-data.live.spec.ts`):** Not run (requires `TWELVE_DATA_API_KEY`; live/paid API calls prohibited without owner authorization).
- **Playwright Browser Acceptance Suite (`tests/browser`):** Not run against a newly restarted staging container (staging containers were not modified or recreated per restrictions).
