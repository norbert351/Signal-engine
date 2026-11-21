# 08 — Testing and Integrity Report

---

## 1. Automated Test Suites Verified After Final Code Edits

| Suite | Command | Passed | Failed | Skipped | Notes |
| --- | --- | ---: | ---: | ---: | --- |
| `pnpm typecheck` | `turbo run typecheck` | **8/8** | 0 | 0 | All 5 workspace packages |
| `@signal-engine/core` | `pnpm --filter @signal-engine/core test` | **109** | 0 | 0 | `21` files; includes `forward-shadow-engine.spec.ts` (hash integrity, `TONUSDT` block, incomplete/future/dup candles, `outcome-v3`, ambiguous intrabar, `20`/`30 bps` costs, sequential confidence sequence) |
| `@signal-engine/api` | `pnpm --filter @signal-engine/api test` | **24** | 0 | 0 | `4` files; includes read-only `forward-shadow/*` endpoints & `operational-security.spec.ts` |
| `@signal-engine/worker` | `pnpm --filter @signal-engine/worker test` | **35** | 0 | 0 | `3` files |
| `@signal-engine/market-data` | `pnpm --filter @signal-engine/market-data test` | **44** | 0 | 4 | `twelve-data.live.spec.ts` (`4` tests) skipped to preserve `0` Twelve Data credits |
| `services/research` | `services/research/.venv/bin/pytest -q` | **69** | 0 | 0 | Parquet, vectorized screening, parity, `job_runner`, causality |

---

## 2. Production & Data Safety Verification
- `tradingExecution`: `false`
- `strategy_configs` (staging DB): `6` total, `0` enabled, `0` approved
- `shadow_signal_evaluations` (staging DB): `37` preserved
- `TONUSDT`: disabled / unavailable
- `.env.staging`: unmodified; no secrets printed
- `extended_crypto_19_dataset_v2.json` SHA-256: `b1aaea032388c82baafb9759247f5e42e878f4be77cbdcbd0b6f1127931459c6` (unchanged)
- Twelve Data credits consumed: `0`
- `DEEPSEEK_API_KEY`: unset (deterministic fallback active)
