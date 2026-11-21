# 04 — Prospective Validation Status (`EXP-09-HTF-A2-BFG-SHADOW-V1`)

## Current Milestone Status
- **Operationally Running:** **YES** (`RUNNING`, `f97254aabcaeb0b8`, cron `2 */4 * * *` active).
- **Prospective Data Successfully Observed:** **PENDING** — Cycle 1 (`21:18:54Z`) rejected pre-start candles (`20:59:59.999Z <= 21:18:53.815Z`). Following the prospective candle integrity correction (`openTime >= started_at`), the `2026-11-21T20:00Z–23:59:59.999Z` bar is also excluded because it opened before `started_at`. The first **fully prospective** 4h candle (`2026-11-22T00:00:00Z–03:59:59.999Z`) will be evaluated at **`2026-11-22T04:02:00Z`**.
- **Signals Generated:** `0`
- **Outcomes Resolved:** `0`
- **Statistically Validated:** **NO**
- **Eligible for Owner Review:** **NO**
