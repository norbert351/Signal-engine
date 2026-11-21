# 12 — Full Test Report

All suites executed **after the final edit** (`packages/core/src/forward-shadow-engine.ts`):
- `pnpm build`: **5/5 packages succeeded**.
- `pnpm typecheck`: **5/5 packages passed** (`0` errors).
- `@signal-engine/core`: **23/23 files, 119/119 tests passed**.
- `@signal-engine/api`: **4/4 files, 24/24 tests passed**.
- `@signal-engine/worker`: **3/3 files, 35/35 tests passed**.
- `@signal-engine/database` (`RUN_DB_INTEGRATION=1` on isolated `se-pg-test` / `signal_test`): **1/1 file, 13/13 tests passed** (`0` failed, `0` skipped).
- `@signal-engine/market-data`: **2/3 files passed (44 tests), 1 skipped (`twelve-data.live.spec.ts`, 4 tests)** — skipped intentionally to consume `0` Twelve Data credits.
- `services/research/.venv/bin/pytest -q`: **69/69 tests passed**.
