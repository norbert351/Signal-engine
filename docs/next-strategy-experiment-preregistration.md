# Next Strategy Experiment Pre-Registration (Stage 5)

**Date:** 2026-11-19  
**Status:** PROPOSAL ONLY — **Awaiting explicit authorization before execution**  
**Selected Candidate:** `WADE-SWEEP-BMS` (Wade Liquidity Sweep + Break in Market Structure)  
**Safety Invariants:** `tradingExecution=false`, all v1/event/v2 strategies disabled and unapproved, `TONUSDT` disabled and unavailable.

---

## 1. Candidate Selection Rationale

Of the three audited candidates, **`WADE-SWEEP-BMS`** is the **only** candidate with:
- Positive overall net expectancy (`+0.002327`, PF `1.1703`) **and** positive OOS net expectancy (`+0.002604`, PF `1.1714`) under `costs-v1` base assumptions.
- Positive net expectancy under `conservative` cost assumptions (`+0.001204`, PF `1.0839`).
- Genuine parameter stability (`4/5 = 80%` positive grid neighbors, `meanTrainExpectancy = +0.001874`, no isolated peak).

By contrast, `CTB-SR-PIN-ENGULF` is negative even under `optimistic` costs (`0/5` grid neighbors, `0/4` symbols), and `EMP-DAY-1` has `3/4` losing symbols plus a Stoch RSI implementation defect.

---

## 2. Research Hypothesis

> **Hypothesis (`WADE-SWEEP-BMS-v1.1-HTF-FILTER`):**  
> Filtering `WADE-SWEEP-BMS` entries to align with the Higher-Timeframe (`4h`/`1d`) EMA20/EMA50 trend direction and excluding `1h` counter-trend / low-volatility chop will reduce maximum drawdown from `43.20%` to `<= 20.0%` and raise purged walk-forward positive fold ratio from `41.67%` to `>= 50.0%` while preserving positive cost-adjusted net expectancy (`PF >= 1.15`).

---

## 3. Exact Proposed Change

1. **HTF Trend Alignment Filter (pre-registered, single structural rule — no grid search):**
   - `LONG` sweep+BMS setups require HTF `EMA(20) > EMA(50)` on the corresponding `trend_bars` (`4h` for `15m`/`1h`, `1d` for `4h`).
   - `SHORT` sweep+BMS setups require HTF `EMA(20) < EMA(50)` on `trend_bars`.
2. **Timeframe Scope Ablation (2 pre-registered arms only):**
   - **Arm A (Control + HTF Filter):** `15m`, `1h`, `4h` with HTF EMA20/50 alignment.
   - **Arm B (`4h` Primary + `15m` HTF-Aligned):** Exclude `1h` (which had PF `0.837` and `42.3%` DD in baseline `v1.0.0`).
3. **Keep core `WADE-SWEEP-BMS` parameters fixed** at `default_params` (`bmsWindow=8`, `slAtrBuffer=0.2`, `swingLeftRight=2`, `minRewardRisk=2.0`, `target2Multiple=3.0`) to prevent overfitting.

---

## 4. Dataset, Timeframe & Instruments

- **Instruments:** `BTCUSDT`, `ETHUSDT`, `BNBUSDT`, `SOLUSDT` (existing `binance_usdm` staging universe; no paid APIs).
- **Timeframes:** `4h` (primary, `1,081+` bars, ~180d) and `15m` (`2,909+` bars, ~30d) / `1h` (`2,167+` bars, ~90d) with `1d` / `4h` `trend_bars`.
- **Dataset Snapshot Requirement:** Freeze an immutable candle snapshot with explicit `start_time`, `end_time`, and full-series SHA-256 manifest before running.

---

## 5. Cost Assumptions

- **Primary Gate:** `costs-v1` `base` (`fee_bps_per_side=5`, `spread_bps=2`, `slippage_bps=3`, `funding_bps_per_8h=1`).
- **Stress Check:** Must remain net-positive under `costs-v1` `conservative` (`6 / 4 / 6 / 2` bps).

---

## 6. Validation Methodology & Untouched OOS Dataset

- **In-Sample / Validation:** Historical data up to `2026-11-19T08:00:00Z` (purged walk-forward with `folds=4`, `purge_bars=5`, `embargo_bars=5`).
- **Untouched OOS Dataset:** **Strictly forward/held-out candles collected after `2026-11-19T08:00:00Z`** (or a newly backfilled earlier historical window not previously inspected during Phase 8). No parameter tuning or broad grid search is permitted against the OOS dataset.

---

## 7. Sample-Size, Success & Failure Conditions

- **Sample-Size Requirements:** `>= 100` total trades and `>= 30` OOS trades (plus reporting cross-stream concurrent overlap).
- **Success Conditions (all required for `RESEARCH_PASS`):**
  1. `totalTrades >= 100` and `oosTrades >= 30`
  2. `oosNetExpectancy > 0` and `oosProfitFactor >= 1.15`
  3. `overallProfitFactor >= 1.00`
  4. `maxDrawdown <= 0.20`
  5. `walkForwardPositiveRatio >= 0.50`
  6. `>= 3/4` symbols with positive net expectancy and positive `conservative` cost expectancy
- **Failure Conditions:** Any mandatory gate failure, `maxDrawdown > 0.20`, `walkForwardPositiveRatio < 0.50`, or negative `conservative` cost expectancy. If Arm A/B fails, `WADE-SWEEP-BMS` is retired or requires longer historical backfill (`>= 180d` on `15m`/`1h`) before any further iteration.
