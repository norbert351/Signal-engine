# 14 — Test and Integrity Report

---

## 1. Automated Test Suites Executed

| Suite | Command | Passed | Failed | Skipped | Notes |
| --- | --- | ---: | ---: | ---: | --- |
| `@signal-engine/core` | `pnpm --filter @signal-engine/core test` | **105** | 0 | 0 | `20` files; includes new `crash-cluster-risk.spec.ts` (`4` tests) & `deepseek-research.spec.ts` (`3` tests) |
| `services/research` | `services/research/.venv/bin/pytest -q services/research/tests/` | **69** | 0 | 0 | Includes `test_advanced_hypotheses.py`, `test_job_runner.py`, `test_validation_parity.py` |
| `pnpm typecheck` / `build` | `pnpm --filter @signal-engine/core build` | Pass | 0 | 0 | Verified after final code edits (`packages/core`) |

*(Note: `twelve-data.live.spec.ts` remains unrun/skipped to preserve `0` Twelve Data credits; database/api/worker code was not modified.)*

---

## 2. Production & Data Safety Verification
- `tradingExecution`: `false` (`TRADING_EXECUTION` unset)
- `strategy_configs` (staging DB): `6` total, `0` enabled, `0` approved
- `shadow_signal_evaluations` (staging DB): `37` preserved
- `TONUSDT`: disabled / unavailable
- `.env.staging`: unmodified; no secrets printed
- `extended_crypto_19_dataset_v2.json` SHA-256: `b1aaea032388c82baafb9759247f5e42e878f4be77cbdcbd0b6f1127931459c6` (unchanged)
- Twelve Data credits consumed: `0`
- Git: `research/volatility-exhaustion-cluster-risk` — no push, no merge into `main`, no deployment.
