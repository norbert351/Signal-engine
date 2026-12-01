# 07. Security & Monorepo Regression Test Results

Full build and regression suite executed after all Telegram security hardening edits (`task-2141`):

- **`pnpm -r build`**: `5` workspace projects built (`0` errors)
- **`@signal-engine/core` (`vitest run`)**: `35` files passed (`35/35`), `190` tests passed (`190/190`)
- **`@signal-engine/api` (`vitest run`)**: `6` files passed (`6/6`), `38` tests passed (`38/38`)
- **`@signal-engine/worker` (`vitest run` against `:15532` test Postgres)**: `10` files passed (`10/10`), `78` tests passed (`78/78`, including `19/19` in `src/telegram-security.spec.ts`)
- **Python `unittest` (`discover -s tests`)**: `26` tests in `0.416s`, `OK`
- **Total**: `332` passed, `0` failed, `0` skipped; `0` real Telegram messages sent.
