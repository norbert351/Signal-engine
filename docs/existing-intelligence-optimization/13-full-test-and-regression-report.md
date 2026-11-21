# 13 — Full Test and Regression Report

Executed after all Stage B edits:

- **TypeScript Build (`pnpm build`):** 5/5 packages succeeded (`@signal-engine/core`, `@signal-engine/database`, `@signal-engine/market-data`, `@signal-engine/worker`, `@signal-engine/api`).
- **TypeScript Typecheck (`pnpm typecheck`):** 5/5 packages passed with 0 errors.
- **Vitest (single-fork sequential):**
  - `@signal-engine/core`: **23/23 files, 117/117 tests passed** (includes `trading-knowledge.spec.ts`, `agent-evaluation.spec.ts`, `signal-integrity.spec.ts`, `signal-pipeline.spec.ts`, `htf-alpha-engine.spec.ts`, `forward-shadow-engine.spec.ts`, `regime-engine-v2.spec.ts`, `cross-market.spec.ts`, `shadow-lifecycle.spec.ts`, `promotion-gate.spec.ts`).
  - `@signal-engine/api`: **4/4 files, 24/24 tests passed**.
  - `@signal-engine/worker`: **3/3 files, 35/35 tests passed**.
  - `@signal-engine/market-data`: **2/3 files passed (44 tests), 1 skipped (`twelve-data.live.spec.ts`, 4 tests)** — zero live Twelve Data credits consumed.
  - `@signal-engine/database`: **1/1 file skipped (13 tests)** (integration suite gated on `RUN_DB_INTEGRATION=1`; not executed).
- **Python Research Suite (`services/research/.venv/bin/pytest -q`):** **69/69 tests passed**.
