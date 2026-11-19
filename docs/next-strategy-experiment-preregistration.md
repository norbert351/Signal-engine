# Next Strategy Experiment Pre-Registration Proposal

**Date:** 2026-11-19  
**Branch:** `feat/research-integrity-audit` (from `84b4652`)  
**Status:** **PROPOSED — AWAITING EXPLICIT AUTHORIZATION** (No optimization run executed; all strategies remain disabled and unapproved)

---

## 1. Candidate Selection

**Selected Candidate:** `WADE-SWEEP-BMS` (`wade-sweep-bms`, v1.0.0) — *Wade Liquidity Sweep + Break in Market Structure*.

### Why `WADE-SWEEP-BMS` (and not `EMP-DAY-1` or `CTB-SR-PIN-ENGULF`)
1. **Only candidate with positive overall, OOS, and conservative-cost expectancy:**
   - Overall (`226` trades): `PF 1.1703`, net expectancy `+0.002327`, net return `+39.96%`.
   - OOS (`53` trades): `PF 1.1714`, net expectancy `+0.002604`.
   - Conservative costs (`6` bps fee/side, `4` bps spread, `6` bps slippage, `2` bps funding/8h): `PF 1.0839`, net expectancy **`+0.001204`** (`EMP-DAY-1` turned `-0.000747`; `CTB-SR-PIN-ENGULF` turned `-0.002131`).
2. **Only candidate with a stable parameter plateau:** `4/5` (`80%`) train grid variants were profitable (`PF 1.1562`–`1.2336`), vs `0/5` for `CTB-SR-PIN-ENGULF` and `0/1` for `EMP-DAY-1`.
3. **Clear, localized failure mode:** `4h` (`36` trades, `PF 1.9272`, `DD 18.88%`) and `15m` (`96` trades, `PF 1.1959`, `DD 17.07%`) were profitable and within the `<= 20%` drawdown gate, whereas **`1h`** (`95` trades, `PF 0.8378`, `DD 42.39%`) drove both the `43.20%` drawdown failure and the `41.67%` walk-forward failure.

*(Note: `EMP-DAY-1` has an implementation defect in `eval_emp_day_1` where `d_prev = k_prev` disables true K/D crossover detection and lacks a `ranging` filter, making it a secondary candidate for bugfix-only verification later, not the primary edge candidate.)*

---

## 2. Pre-Registered Research Hypothesis

> **Hypothesis (`WADE-SWEEP-BMS-4H-HTF-V2`):**  
> Restricting `wade-sweep-bms` to the `4h` timeframe (eliminating the `1h` structural chop bleed) and adding a causal higher-timeframe (`1d` EMA20 vs EMA50) directional alignment filter with a `48`-bar (`8`-day) setup/trade max-holding cap will reduce maximum drawdown from `43.20%` to `<= 20.0%` and raise purged walk-forward positive fold consistency from `41.67%` to `>= 50.0%` while preserving positive conservative-cost expectancy.

---

## 3. Exact Proposed Change (Single Focused Variant)

Compared to `wade-sweep-bms` v1.0.0 (`services/research/signal_engine_research/source_strategies.py:156-236`):
1. **Timeframe scope:** Evaluate `4h` only (removing `1h` where `PF = 0.8378`, `DD = 42.39%`, and `15m` to eliminate cross-timeframe trade overlap).
2. **HTF Trend Filter (`1d`):** Allow `LONG` setups only when prior completed `1d` bar has `EMA20 > EMA50`, and `SHORT` setups only when `EMA20 < EMA50`.
3. **Base Parameters (fixed, from existing plateau — no OOS tuning):** `bmsWindow = 8`, `slAtrBuffer = 0.35` (the lowest-drawdown plateau point in v1.0.0 train grid: `DD = 22.47%`, `PF = 1.1966`), `swingLeftRight = 2`, `minRewardRisk = 2.0`, `target2Multiple = 3.0`.
4. **Max Holding Cap:** `maxHoldingBars = 48` (`8` days on `4h`) to truncate tail stagnation (`88.91h` avg hold in v1.0.0).

---

## 4. Dataset, Instruments, Timeframe & Untouched OOS Design

- **Instruments:** `BTCUSDT`, `ETHUSDT`, `BNBUSDT`, `SOLUSDT` (`binance_usdm` perpetuals; `TONUSDT` remains disabled and excluded).
- **Timeframes:** `4h` entry timeframe, `1d` higher-timeframe trend context.
- **Required Historical Collection (Authorization Needed):**
  - Current staging `4h` history is only `1,080` bars (~`180` days, `2026-05-23` to `2026-11-19`), which yielded only `36` trades across all 4 symbols (`~9` trades/symbol).
  - **Minimum required history:** `>= 4,380` `4h` bars (~`24` months, e.g. `2024-11-19` to `2026-11-19`) and corresponding `1d` bars (`~730` bars) per symbol via `binance_usdm` public historical backfill (zero paid API cost).
- **Dataset Split & Untouched OOS Holdout:**
  - **Train / Validation (75%):** Earliest `18` months (`2024-11-19` to `2026-05-19`), used for causal verification and `4`-fold purged walk-forward (`purgeBars=10`, `embargoBars=10`).
  - **Untouched OOS Holdout (25%):** Most recent `6` months (`2026-05-19` to `2026-11-19`), locked via immutable dataset snapshot SHA-256 manifest **before** any run and evaluated **exactly once** on the pre-registered configuration. No parameter grid or threshold search is permitted against OOS.

---

## 5. Cost Assumptions (`costs-v1`)

All evaluations must pass `base` and remain positive under `conservative`:
- **`base`:** `5` bps fee/side, `2` bps spread, `3` bps slippage, `1` bps funding/8h.
- **`conservative`:** `6` bps fee/side, `4` bps spread, `6` bps slippage, `2` bps funding/8h.

---

## 6. Sample-Size, Success & Failure Conditions

### Sample-Size Requirements (Effective & Raw)
- **Total trades:** `>= 120` across the 4 instruments (`>= 30` per instrument target).
- **Untouched OOS trades:** `>= 35` across the 4 instruments.
- **Deduplicated effective sample size:** No cross-timeframe overlap (single `4h` timeframe); report both raw and same-day cluster-adjusted trade counts.

### Success Conditions (ALL Mandatory for `RESEARCH_PASS`)
1. `dataQualityStatus == "VALID"` and immutable dataset manifest recorded.
2. `totalTrades >= 120` and `oosTrades >= 35`.
3. `overallProfitFactor >= 1.10` and `oosProfitFactor >= 1.15` (`base` costs).
4. `oosNetExpectancy > 0` (`base` costs) AND `conservativeNetExpectancy > 0`.
5. `maxDrawdown <= 0.20` (both overall and OOS).
6. `walkForwardPositiveRatio >= 0.50` across purged walk-forward folds.
7. `>= 3/4` instruments with positive `base` net expectancy (no single-symbol dependency).

### Failure Conditions (Immediate Rejection / Stop)
- Any mandatory gate above fails, OR `conservative` net expectancy `<= 0`, OR `< 3/4` instruments profitable.
- Strategy remains **disabled (`enabled=false`) and unapproved (`approved=false`)** regardless of outcome; any `RESEARCH_PASS` only qualifies for subsequent isolated shadow testing review.

---

## 7. Authorization Gate

Execution of this experiment is **paused pending explicit user authorization** for:
1. Backfilling `24` months of `4h`/`1d` `binance_usdm` historical candles into staging/research storage.
2. Adding the `wade-sweep-bms` v2 (`1d` HTF filter + `48`-bar hold cap) implementation and running the pre-registered validation.
