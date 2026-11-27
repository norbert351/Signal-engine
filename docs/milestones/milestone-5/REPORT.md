# Milestone 5 Report — Quantitative Research and Strategy Qualification

**Date (UTC):** `2026-11-27T23:26Z`  
**Status:** **Completed**  
**Acceptance Verdict:** **PASSED**

---

## 1. Starting State
- `packages/core/src/promotion-gate.ts` checked `sampleInsufficient` before `nonSampleFailed`, labeling failing low-sample strategies as `INSUFFICIENT_SAMPLE` instead of `FAILED`.
- `services/research/signal_engine_research/validation.py` computed `purgedWalkForward` but never enforced walk-forward positive fold ratio (`>= 0.50`) in `failure_reasons` and never called `compute_dependence_stats`.
- `services/research/signal_engine_research/data_integrity.py` hashed only `first` and `last` bars in `compute_dataset_version` and skipped gap checks for `forex`.

## 2. Work Completed
- Updated `ResearchPromotionGateService.evaluate` (`packages/core/src/promotion-gate.ts`) so non-sample failures (`negative expectancy`, `low PF`, `excessive drawdown`, etc.) return `FAILED` even when trade count is below threshold, while preserving all promotion thresholds unchanged.
- Wired purged walk-forward positive fold ratio (`>= 0.50`) and `compute_dependence_stats` into `validate_hypothesis` (`services/research/signal_engine_research/validation.py`).
- Updated `compute_dataset_version` to hash all bars in chronological order and enabled weekend-aware intraday gap detection for `forex` in `validate_dataset` (`services/research/signal_engine_research/data_integrity.py`).
- Added `services/research/tests/test_data_integrity.py` (2 tests).

## 3. Files Changed
- `packages/core/src/promotion-gate.ts`
- `services/research/signal_engine_research/validation.py`
- `services/research/signal_engine_research/data_integrity.py`
- `services/research/tests/test_data_integrity.py` (new)

## 4. Database Changes
- None.

## 5. Tests Run & Results
- `services/research/.venv/bin/pytest services/research/tests -q`: **71/71 passed**
- `pnpm --filter @signal-engine/core build && pnpm --filter @signal-engine/core test -- --run`: **24 files, 130/130 passed**
- TS/Python Parity (`tests/parity/compare.mjs`): **6/6 strategies `PARITY_OK`**, 96 fixtures, 0 material differences

## 6. Outstanding Problems & Known Limitations
- 0/6 core strategies and 0/3 source-derived candidates pass all promotion gates; all strategies remain `enabled=false, approved=false`.

## 7. Resource Impact
- Negligible.
