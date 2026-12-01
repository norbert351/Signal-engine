# 11. Test Results — Evidence Reliability & Reproducibility Programme

**Date:** 2026-12-01  
**Branch:** `research/evidence-reliability`  

## 1. Post-Final-Edit Test Suite Results

| Suite | Command | Result |
|---|---|---|
| Monorepo Build | `pnpm -r build` | **PASS** (5 workspace projects) |
| Core (`@signal-engine/core`) | `pnpm --filter @signal-engine/core test` | **34 files, 186 tests passed** (0 failed) |
| API (`@signal-engine/api`) | `pnpm --filter @signal-engine/api test` | **6 files, 38 tests passed** (0 failed) |
| Worker (`@signal-engine/worker`) | `DATABASE_URL=...15532/signal_test pnpm --filter @signal-engine/worker test` | **9 files, 59 tests passed** (0 failed) |
| Python Unit Tests | `python3 -m unittest discover -s tests -p "test_*.py"` | **16 tests passed** (`0.096s`, `OK`) |
