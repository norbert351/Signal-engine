# 09. Test Results — Trade Evidence Completion Programme

**Date:** 2026-12-01  
**Branch:** `research/trade-evidence-completion`  

## 1. Post-Final-Edit Test Suite Results

| Suite | Command | Result |
|---|---|---|
| Monorepo Build | `pnpm -r build` | PASS (5 workspace projects) |
| Core (`@signal-engine/core`) | `pnpm --filter @signal-engine/core test` | **33 files, 182 tests passed** (0 failed) |
| API (`@signal-engine/api`) | `pnpm --filter @signal-engine/api test` | **6 files, 38 tests passed** (0 failed) |
| Worker (`@signal-engine/worker`) | `DATABASE_URL=...15532/signal_test pnpm --filter @signal-engine/worker test` | **9 files, 59 tests passed** (0 failed) |
| Python Unit Tests | `python3 -m unittest discover -s tests -p "test_*.py"` | **14 tests passed** (`0.067s`, `OK`) |

## 2. New Regression Coverage Added

- `packages/core/src/trade-evidence-completion.spec.ts` (5 tests):
  - `LONG` and `SHORT` MFE/MAE reconstruction strictly within `[entryTimeMs, exitTimeMs]` ignoring pre-entry & post-exit spikes.
  - `INTRABAR_ORDER_AMBIGUOUS`, `PARTIALLY_RECONSTRUCTED` (missing candle count), and `INVALID_TRADE_LIFECYCLE` (zero initial risk).
  - Causal exit regime reconstruction prefix-invariance under post-exit crash.
  - Adversarial chronological replay (simultaneous entries/exits, 5-open / 2-same-dir caps, +50R overflow rejection, duplicate ID rejection).
  - Unequal-cluster-size Kish `nEff` bound (`nEff <= equalSizeNEff <= rawTradeCount`).
- `apps/api/src/dashboard.controller.spec.ts`: verified `reconstructionCoverage` & `trackAExport` on `GET /nextgen/trade-evidence`.
