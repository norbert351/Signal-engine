# Phase F: Mandatory Owner Checkpoint — Pre-Backtest Signoff

**Status:** **STOPPED AT MANDATORY OWNER CHECKPOINT (NO BACKTESTS EXECUTED)**  
**Branch:** `feat/crypto-signal-pipeline`  
**Production Status:** NOT AUTHORIZED FOR DEPLOYMENT (`tradingExecution = false` everywhere; production `:4400` untouched).

---

## 1. Baseline & Safeguards Verification

- `EXP-08-FORWARD-SHADOW-V1`: `configuration_hash = b62f70677f206c08`, `state = RUNNING` (unchanged).
- `EXP-09-HTF-A2-BFG-SHADOW-V1`: `configuration_hash = f97254aabcaeb0b8`, `state = RUNNING` (unchanged).
- `TONUSDT`: `enabled = false`, `available = false` (excluded).
- `se-pg-test`: bound to `0.0.0.0:15532->5432/tcp` (preserved).
- Untracked file preserved: `docs/forward-validation-and-shadow-qualification/11-comprehensive-operational-verification.md`.

## 2. VPS & Staging Resource Optimization Summary

- Optimized `candleFreshness()` in `packages/database/src/system-repository.ts` from a `3,320.4 ms` full-table scan (`Seq Scan on market_candles`) to a `102.5 ms` `LATERAL` index scan using `candle_lookup_idx` (**32.4x faster**, **O(1)** independent of historical table growth).
- Reversibly tuned staging worker intervals in `/home/deploy/Signal-engine-staging/.env.staging` (backup `.env.staging.bak-phaseb`) and recreated staging worker containers; idle worker CPU dropped to `0.00%–0.04%`. Host-wide `CPU PSI avg60` (~47.8%) remains elevated due to co-located non-staging services untouched per scope.

## 3. Historical Data Backup, Expansion & Quality Summary

- Pre-Phase-C `pg_dump -Fc` backup (`68 MB`) verified via isolated `postgres:17-alpine` `pg_restore` (`100` tables, `1,021,366` candles).
- Backfilled all `19` enabled symbols across `1h` (`3y`, `26,281` bars), `4h` (`3y`, `6,570` bars), `1d` (`3y`, `1,095` bars), and `15m` (`2y`, `70,083–70,084` bars).
- Total staging `market_candles`: `2,885,108` rows (`1,525 MB`); total DB size: `1,598 MB`.
- Integrity verification across all `76` series: **`0` duplicates, `0` missing bars, `0` bad OHLC rows, `0` unaligned timestamps**.

## 4. Frozen Pre-Registered Strategy Specifications (`12` Variants Total)

Frozen in [strategy_specs.json](file:///home/deploy/Signal-engine/research/crypto_next_generation/strategy_specs.json) (`backtestExecuted = false`, `tradingExecution = false`, `enabled = false`, `approved = false`):
- **Track A (Intraday `15m`, `1h` — 6 variants):** `NX-INTRA-1H-MS-REGIME-V1` (`0dec86bdd8f86d90`), `NX-INTRA-1H-OB-CHOCH-V1` (`3ad673d7ccd587e7`), `NX-INTRA-1H-EMA-PULLBACK-V1` (`8b663030ed9fc875`), `NX-INTRA-1H-VWAP-SR-CROSS-V1` (`24edbb61f59439ed`), `NX-INTRA-15M-SWEEP-BMS-V1` (`046a0fac798b0ed1`), `NX-INTRA-15M-VOL-BREAKOUT-V1` (`d59dc233b39b9f46`).
- **Track B (Swing `4h`, `1d` — 6 variants):** `NX-SWING-4H-MS-BOS-V1` (`0a75ef8f0840eeb1`), `NX-SWING-4H-EMA-TREND-V1` (`fd650b25aa52fccf`), `NX-SWING-4H-OB-MITIGATION-V1` (`4fa0a2d38c933565`), `NX-SWING-4H-STAGE-REV-V1` (`34419c2d5d52649a`), `NX-SWING-1D-DONCHIAN-TREND-V1` (`6c454019d7daddf2`), `NX-SWING-1D-PULLBACK-SWING-V1` (`c41a6ddad4a03483`).

## 5. Verification Tests

- `@signal-engine/core`: `27` files, `138` tests passed.
- `@signal-engine/api`: `6` files, `38` tests passed.
- `@signal-engine/worker`: `8` files, `56` tests passed (with `se-pg-test` `:15532`).
- Python (`unittest`): `7/7` tests passed (`test_backfill_nextgen_history.py` + `test_nextgen_specs_and_quality.py`).

## 6. Recommended Next Step (Requires Explicit Owner Approval)

Approve executing **Track A (Intraday)** and **Track B (Swing)** isolated backtest & walk-forward evaluations sequentially against the frozen `strategy_specs.json` hashes on the expanded 2–3 year dataset, keeping all qualification gates unchanged and all strategies `DISABLED` pending results.
