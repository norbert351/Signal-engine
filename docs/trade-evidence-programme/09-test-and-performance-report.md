# 09. Test and Performance Report

**Date:** 2026-11-30  
**Branch:** `feat/crypto-signal-pipeline`  

## 1. Test Suite Results (Post-Final Code Edit)

| Suite | Command | Result |
|---|---|---|
| Monorepo Build | `pnpm -r build` | PASS (5 workspace projects) |
| Core (`@signal-engine/core`) | `pnpm --filter @signal-engine/core test` | **32 files, 177 tests passed** (0 failed) |
| API (`@signal-engine/api`) | `pnpm --filter @signal-engine/api test` | **6 files, 38 tests passed** (0 failed) |
| Worker (`@signal-engine/worker`) | `DATABASE_URL=...15532/signal_test pnpm --filter @signal-engine/worker test` | **9 files, 59 tests passed** (0 failed) |
| Python Unit Tests | `python3 -m unittest discover -s tests -p "test_*.py"` | **14 tests passed** (`0.352s`, `OK`) |

## 2. Historical Materialization & Replay Performance

- Runner: `scripts/run_trade_evidence_programme.py` (with `nice(10)` + `flock` + resource preflight).
- Strategies materialized: `14` (`8` Signal Quality + `6` Track B Swing) across `19` symbols (`2,919,226` `market_candles` in `signal_engine_staging` DB).
- Total raw trades exported: `14,502` (`trade_evidence.jsonl`, `14 MB`, SHA-256 prefix `66960b187c5392cb`).
- Reconciliation (`evidence_import_report.json`): **14/14** strategies matched `historicalAggregateCappedTrades` exactly (`countMatchesAggregate: true`); `expectancyDiff20bps` within `0.0000–0.0020R`.
- Host Resources after run (`free -m`): `7941 MB` total RAM, `3032 MB` available, `456 MB` free swap, `18G` free disk.
