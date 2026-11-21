# 17 — Full Test Report

Executed after final Stage C edit (`qualification-engine.ts` + `promotion-gate.spec.ts`):
- `pnpm build`: **5/5 packages succeeded**.
- `pnpm typecheck`: **5/5 packages passed** (0 errors).
- `@signal-engine/core` (single-fork vitest): **23/23 files, 118/118 tests passed**.
- `@signal-engine/api`: **4/4 files, 24/24 tests passed**.
- `@signal-engine/worker`: **3/3 files, 35/35 tests passed**.
- `@signal-engine/market-data`: **2/3 files passed (44 tests), 1 skipped (`twelve-data.live.spec.ts`, 4 tests)** — zero Twelve Data credits consumed.
- `@signal-engine/database`: **1/1 file skipped (13 tests)** — skipped because `RUN_DB_INTEGRATION=1` against the isolated test DB was not enabled; **not** reported as passed.
- `services/research/.venv/bin/pytest -q`: **69/69 tests passed**.
