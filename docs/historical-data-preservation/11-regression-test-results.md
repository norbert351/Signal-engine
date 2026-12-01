# 11. Monorepo Build & Regression Test Results

Full monorepo build and test suite executed after all implementation edits (`task-1806`):

- **Workspace Build (`pnpm -r build`)**: `0` errors across all 5 TypeScript workspace projects (`@signal-engine/core`, `@signal-engine/database`, `@signal-engine/market-data`, `@signal-engine/api`, `@signal-engine/worker`).
- **`@signal-engine/core` (`vitest run`)**: `35` test files passed (`35/35`), `189` tests passed (`189/189`).
- **`@signal-engine/api` (`vitest run`)**: `6` test files passed (`6/6`), `38` tests passed (`38/38`).
- **`@signal-engine/worker` (`vitest run` against `:15532` test Postgres)**: `9` test files passed (`9/9`), `59` tests passed (`59/59`).
- **Python unit tests (`python3 -m unittest discover -s tests -p "test_*.py"`)**: `17` tests ran in `0.456s`, `OK`.

Total verified automated checks: `303` tests passed, `0` failed, `0` skipped.
