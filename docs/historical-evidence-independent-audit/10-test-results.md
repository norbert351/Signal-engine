# 10. Regression Test Results

Full monorepo build and test suite executed after all audit remediations (`task-1985`):

- **Workspace Build (`pnpm -r build`)**: `0` errors across all `5` TypeScript workspace projects.
- **`@signal-engine/core` (`vitest run`)**: `35` test files passed (`35/35`), `190` tests passed (`190/190`).
- **`@signal-engine/api` (`vitest run`)**: `6` test files passed (`6/6`), `38` tests passed (`38/38`).
- **`@signal-engine/worker` (`vitest run` against `:15532` test Postgres)**: `9` test files passed (`9/9`), `59` tests passed (`59/59`).
- **Python unit tests (`python3 -m unittest discover -s tests -p "test_*.py"`)**: `24` tests ran in `0.517s`, `OK`.

Total verified automated checks: `311` tests passed (`287` TypeScript + `24` Python), `0` failed, `0` skipped.
