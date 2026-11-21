# 15 — Test and Failure Injection Report

---

## Automated Test Suites Verified After Final Code Edits

| Suite | Command | Passed | Failed | Skipped | Notes |
| --- | --- | ---: | ---: | ---: | --- |
| `pnpm typecheck` | `turbo run typecheck` | **8/8** | 0 | 0 | All 5 workspace packages (`core`, `database`, `market-data`, `api`, `worker`) |
| `@signal-engine/core` | `pnpm --filter @signal-engine/core test` | **108** | 0 | 0 | `21` files; includes `forward-shadow-engine.spec.ts` (hash mismatch, `TONUSDT` block, incomplete/future candle rejection, deterministic `outcome-v3`, sequential confidence sequence) & `crash-cluster-risk.spec.ts` |
| `@signal-engine/api` | `pnpm --filter @signal-engine/api test` | **24** | 0 | 0 | `4` files; includes `research.controller.spec.ts` forward-shadow read-only endpoint tests & `operational-security.spec.ts` |
| `services/research` | `services/research/.venv/bin/pytest -q` | **69** | 0 | 0 | Unchanged Python research suite |

*(Note: `twelve-data.live.spec.ts` remains skipped/unrun to preserve `0` Twelve Data credits.)*
