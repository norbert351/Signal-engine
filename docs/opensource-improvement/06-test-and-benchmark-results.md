# 06 — Test and Benchmark Results

**Date:** 2026-11-21  
**Branch:** `feat/targeted-open-source-improvements`

---

## 1. TypeScript & Build Verification
- `pnpm typecheck`: **8/8 tasks successful** (`@signal-engine/core`, `@signal-engine/database`, `@signal-engine/market-data`, `@signal-engine/api`, `@signal-engine/worker`).
- `pnpm build`: **exited with code 0** across all 5 packages.

## 2. Automated Test Suite Results

| Suite | Command | Passed | Failed | Skipped | Notes |
| --- | --- | ---: | ---: | ---: | --- |
| `@signal-engine/core` | `pnpm --filter @signal-engine/core test` | 100 | 0 | 0 | 18 test files; includes `risk-outcome-portfolio.spec.ts` (7 tests, cooldown regression) |
| `@signal-engine/database` | `TEST_DATABASE_URL=postgres://test:test@127.0.0.1:15532/signal_test pnpm --filter @signal-engine/database test` | 13 | 0 | 0 | 1 test file (`system-repository.spec.ts`) against isolated `se-pg-test` |
| `@signal-engine/market-data` | `pnpm --filter @signal-engine/market-data test` | 44 | 0 | 4 | 2 files passed, 1 skipped (`twelve-data.live.spec.ts` live credit suite) |
| `@signal-engine/api` | `pnpm --filter @signal-engine/api test` | 23 | 0 | 0 | 4 test files |
| `@signal-engine/worker` | `pnpm --filter @signal-engine/worker test` | 35 | 0 | 0 | 3 test files |
| `services/research` (Python) | `docker run ... pytest -q` | 59 | 3 | 0 | All `catalog`, `screener`, `validation`, `strategies`, `backtest`, `portfolio_integrity`, `api`, `indicators`, `knowledge` tests passed; 3 `test_job_runner.py` tests failed due to host swap (`free swap 110.7 MB < required 128.0 MB`) |

## 3. Parquet Historical Catalog Round-Trip & Benchmark (`extended_crypto_19_dataset_v2.json`)
- **Source Dataset:** `304,304` candles, `49,031,694` bytes, SHA-256 `b1aaea032388c82baafb9759247f5e42e878f4be77cbdcbd0b6f1127931459c6` (unmodified).
- **Parquet Output:** `7,816,551` bytes (**6.27x smaller**).
- **Round-Trip Verification:** `valid = true` (`sourceRows = 304304`, `parquetRows = 304304`, `timestampsMatch = true`, `closesMatch = true`).
- **Load Timing:**
  - `json.loads()` full load: `1.3914s`
  - `load_parquet_candles()` full load: `0.0725s` (**19.19x speedup**)
  - `load_parquet_candles(symbol="BTCUSDT", timeframe="1h")` (`8,759` rows): `0.0496s` (**28.05x speedup**)
