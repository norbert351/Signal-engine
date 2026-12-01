# 01. Baseline Audit — Trade Evidence Completion Programme

**Date:** 2026-12-01T00:52:08+01:00  
**Branch:** `research/trade-evidence-completion` (from `feat/crypto-signal-pipeline` at `01143e0`)  
**Previous Programme Report:** `docs/trade-evidence-programme/10-final-acceptance-report.md`  

## 1. Host & Resource Baseline

- **Memory (`free -m`):** `7941 MB` total, `4703 MB` used, `3237 MB` available; Swap `4095 MB` total, `457 MB` free.
- **CPU PSI (`/proc/pressure/cpu`):** `some avg10=64.82 avg60=70.32 avg300=64.32`
- **Memory PSI (`/proc/pressure/memory`):** `some avg10=0.47 avg60=0.16 avg300=0.10`
- **Disk (`df -h /`):** `96G` total, `78G` used, `18G` available (`82%` used).
- **Running Research Jobs:** Only long-lived `uvicorn signal_engine_research.api:app` services (prod & staging); no conflicting batch backtest scripts running.

## 2. Protected-State Verification

| Item | Required | Observed | Status |
|---|---|---|---|
| `EXP-08-FORWARD-SHADOW-V1` | `RUNNING`, `b62f70677f206c08` | `RUNNING`, `b62f70677f206c08` | PASS |
| `EXP-09-HTF-A2-BFG-SHADOW-V1` | `RUNNING`, `f97254aabcaeb0b8` | `RUNNING`, `f97254aabcaeb0b8` | PASS |
| `EXP-10-SWING-1D-DONCHIAN-SHADOW-V1` | `OWNER_APPROVED`, `6c454019d7daddf2`, `started_at = NULL` | `OWNER_APPROVED`, `6c454019d7daddf2`, `started_at = NULL` | PASS |
| `TONUSDT` | `enabled = false`, `available = false` | `f`, `f` | PASS |
| `tradingExecution` / `autoPromotionAllowed` / `autoRetrainAllowed` | `false` / `false` / `false` | `false` / `false` / `false` | PASS |

## 3. Baseline Test Counts (at `01143e0`)

- `pnpm -r build`: PASS (5 workspace packages)
- `@signal-engine/core`: 32 files, 177 tests passed
- `@signal-engine/api`: 6 files, 38 tests passed
- `@signal-engine/worker`: 9 files, 59 tests passed
- Python `unittest`: 14 tests passed
