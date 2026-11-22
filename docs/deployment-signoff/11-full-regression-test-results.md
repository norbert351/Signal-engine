# 11 — Full Regression Test Results

**Branch:** `ops/final-deployment-signoff`  
**Date:** 2026-11-22

---

## 1. Automated Suite Results

| Suite | Command | Passed | Failed | Skipped | Notes |
|---|---|---|---|---|---|
| Workspace Build | `pnpm build` | 5/5 packages | 0 | 0 | Clean |
| Workspace Typecheck | `pnpm typecheck` | 5/5 packages | 0 | 0 | Clean |
| `@signal-engine/core` | `pnpm test` | 126 | 0 | 0 | Includes `6/6` `resource-policy.spec.ts` |
| `@signal-engine/api` | `pnpm test` | 37 | 0 | 0 | 6 test files |
| `@signal-engine/worker` | `pnpm test` | 35 | 0 | 0 | 3 test files |
| `@signal-engine/market-data` | `pnpm test` | 44 | 0 | 4 | 4 live Twelve Data tests skipped (credit preservation) |
| `@signal-engine/database` | `TEST_DATABASE_URL=postgresql://test:test@127.0.0.1:15532/signal_test pnpm --filter @signal-engine/database test` | 13 | 0 | 0 | Ran against `se-pg-test` |
| Python Research | `docker run --rm --entrypoint pytest -v "$PWD":/repo -w /repo/services/research signal-engine-staging-research:local -q` | 68 | 0 | 1 | Clean |
| **Total Unit + Integration** | — | **323** | **0** | **5** | — |
| Browser Acceptance | `tests/browser/run-browser-acceptance.sh` (Chromium `133.0.6943.16`) | 9 views, 4 viewports, auth | 0 | 0 | `0` page errors, `0` 5xx responses |
| Docker Builds | `docker build -f Dockerfile.api` & `Dockerfile.worker` | 2/2 | 0 | 0 | `v24.22.3` verified in both containers |
