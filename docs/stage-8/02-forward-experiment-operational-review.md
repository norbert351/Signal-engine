# 02 — EXP-08 and EXP-09 Operational Review (Phase C)

**Date (UTC):** `2026-11-27T23:37Z`

---

## 1. EXP-08 (`EXP-08-FORWARD-SHADOW-V1`)
- **Frozen Hash:** `b62f70677f206c08` (unchanged)
- **State:** `RUNNING` (started `2026-11-21T08:09:40Z`)
- **Last Successful Cycle:** `2026-11-27T22:02:15Z` (`lastProcessedCloseMs: 1795816930394`)
- **Latest Cron Attempt (`2026-11-27T23:02:01Z`):** **SKIPPED** (`SKIP resource_pressure free_swap_mb=17`, current free swap `9 MiB < 128 MiB`)
- **Signal Counts:** **2 Accepted** (`ADAUSDT 1h`, `NEARUSDT 1h` evaluated at `2026-11-27T15:59:59.999Z`), **13 Rejected**
- **Outcomes:** **2 `PENDING_OUTCOME`**, **0 resolved**
- **Leakage Check:** All accepted signals occurred ~6 days after `started_at` (`2026-11-21T08:09:40Z`). Zero historical leakage.
- **Preflight Patch Review (`docs/final-deployment-qualification/exp08-preflight.patch` & `scripts/activate-exp08-preflight.sh`):**
  - **Status:** **INACTIVE** (not activated per Checkpoint C).
  - **Effect if Authorized:** Replaces the single `FREE_SWAP_MB < 128` check with `evaluateResourcePreflight()` (checking `MemAvailable`, `SwapFree`, `PSI`, `loadPerCpu`, `diskFreeGb`), allowing `EXP-08` to run when `MemAvailable` is healthy (`2.8 GiB`) and `Memory PSI` is `0.00`.
  - **Authorization Command:** `OWNER_AUTHORIZED=yes bash scripts/activate-exp08-preflight.sh`

---

## 2. EXP-09 (`EXP-09-HTF-A2-BFG-SHADOW-V1`)
- **Frozen Hash:** `f97254aabcaeb0b8` (unchanged)
- **State:** `RUNNING` (started `2026-11-21T21:18:53Z`)
- **Last Successful Cycle:** `2026-11-27T23:02:27Z` (`19/19 healthy instruments, 0 signals persisted, 0 outcomes resolved`)
- **Signal Counts:** **11 Accepted** (all `4h` SHORTs), **95 Rejected**
- **Outcomes:** **8 `STOP_LOSS_HIT`**, **3 `PENDING_OUTCOME`** (`ARBUSDT`, `APTUSDT`, `DOTUSDT`)
- **Leakage Check:** All 11 accepted signals have `evaluation_timestamp` between `2026-11-22T03:59:59Z` and `2026-11-24T23:59:59Z` (after `started_at` `2026-11-21T21:18:53Z`). Zero historical leakage.
- **Root-Cause Analysis of 8 `STOP_LOSS_HIT` Outcomes:**
  - **Validity & Tracking:** Outcome tracking is valid; realized net R values (`-1.0228R` to `-1.0573R`) accurately reflect `-1R` stop-loss plus `cost-v2-20bps` round-trip cost.
  - **Correlated Risk:** **6 of 8** stop-losses (`AVAXUSDT`, `ADAUSDT`, `BCHUSDT`, `SOLUSDT`, `DOGEUSDT`) resolved on the **exact same `2026-11-23T13:59:59.999Z` candle** during a broad altcoin market bounce, demonstrating high cross-symbol correlation.
  - **Sample Size:** 8 resolved trades is far below the 30-trade OOS / 100-trade total statistical minimum. No strategy conclusion can be drawn; continued forward observation is required.
