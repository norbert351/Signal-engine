# Next Strategy Experiment Pre-Registration Proposal

**Date:** 2026-11-19  
**Selected Candidate:** `WADE-SWEEP-BMS` (Wade Liquidity Sweep + Break in Market Structure)  
**Status:** **PROPOSAL ONLY — AWAITING EXPLICIT AUTHORIZATION** (no optimization run, no OOS search, strategy remains disabled)

---

## 1. Candidate Selection Rationale

Among the three audited candidates, **`WADE-SWEEP-BMS`** is the single most promising candidate for controlled follow-up investigation:
1. **Only candidate with positive overall net expectancy & compounding return:** `+0.002327` net expectancy (`+23.3 bps`), `+39.96%` net return (`PF 1.1703`, `226` trades).
2. **Only candidate surviving `conservative` cost assumptions:** `PF 1.0839`, net expectancy `+0.001204` under `conservative` costs (`6 bps` fee/side, `4 bps` spread, `6 bps` slippage, `2 bps/8h` funding).
3. **Only candidate with a verified parameter plateau:** `4/5` (`80%`) parameter neighbors positive on train (`meanTrainExpectancy = +0.001874`, `std = 0.001104`).
4. **Clear, mechanistically explainable failure mode:** Failure was driven by `max_drawdown = 43.20%` and `walk_forward_consistency = 41.67%`, which trace directly to:
   - Unfiltered counter-trend `LONG` entries (`122` trades, `PF 0.768`, `DD 60.5%`) vs. `SHORT` (`105` trades, `PF 1.893`, `DD 13.6%`).
   - `1h` noise (`95` trades, `PF 0.837`, `DD 42.3%`) vs. `4h` structural clarity (`36` trades, `PF 1.899`, `DD 19.6%`).

---

## 2. Pre-Registration Specification

- **Research Hypothesis:**  
  Filtering `WADE-SWEEP-BMS` entries to align with the higher-timeframe trend (`EMA20 > EMA50` on `4h` for `15m`/`1h` entries, or `1d` for `4h` entries) will eliminate counter-trend "falling-knife" liquidity sweeps, reducing overall `max_drawdown` below `20%` and raising walk-forward positive fold ratio above `50%` while preserving positive net expectancy under `base` and `conservative` costs.
- **Exact Proposed Change:**  
  Add a single binary HTF trend-alignment gate in `eval_wade_sweep_bms` (comparing `EMA20` vs `EMA50` on `prepared["trend"]` bars, zero lookahead) so `LONG` setups require `trend_ema20 > trend_ema50` and `SHORT` setups require `trend_ema20 < trend_ema50`. Keep `bmsWindow=8`, `slAtrBuffer=0.2`, `swingLeftRight=2` fixed as the primary hypothesis (with the existing 5-point `param_grid` evaluated strictly on the **train** split for plateau verification).
- **Reason Supported by Failure Evidence:**  
  Reproduced breakdown shows `LONG` trades had `27.0%` win rate, `PF 0.768`, and `60.5%` drawdown during the Aug–Nov 2026 downtrend/chop, whereas `SHORT` trades had `47.6%` win rate, `PF 1.893`, and `13.6%` drawdown.
- **Dataset & Timeframe:**  
  - Frozen immutable snapshot of existing historical candles (no live-drifting slices).
  - Primary evaluation on `4h` and `1h` (and secondary check on `15m` separately, without pooling overlapping timeframes into a single inflated trade count).
  - Note: Existing `4h` history (`1,081` bars, May–Nov 2026) yielded `36` trades across 4 symbols; **longer historical backfill (>= 12–18 months)** on `binance_usdm` is recommended before final OOS evaluation so `4h` alone meets sample-size requirements.
- **Instruments:**  
  `BTCUSDT`, `ETHUSDT`, `BNBUSDT`, `SOLUSDT` (`crypto_perpetual`, `binance_usdm`). `TONUSDT` remains disabled and excluded.
- **Cost Assumptions (`costs-v1`):**  
  - Primary gate: `base` (`fee_bps_per_side=5`, `spread_bps=2`, `slippage_bps=3`, `funding_bps_per_8h=1`).
  - Stress check: `conservative` (`6 / 4 / 6 / 2`) must remain positive net expectancy.
- **Validation Methodology:**  
  1. Freeze `train` / `validation` / `oos` timestamps **before** running any code.
  2. Evaluate hypothesis + 5-point `param_grid` plateau on `train` + `validation` + purged walk-forward (`folds=4, purge_bars=5, embargo_bars=5`) only.
  3. **Untouched OOS Dataset:** Held-out final `20%` chronological window (locked by explicit timestamp) evaluated **exactly once** after train/validation sign-off. No parameter tuning on OOS.
- **Sample-Size Requirements:**  
  - `>= 100` total trades and `>= 30` OOS trades **per evaluated timeframe stream** (no cross-timeframe pooling to inflate $N$).
- **Success Conditions (All Mandatory):**  
  - `overallProfitFactor >= 1.0`, `oosProfitFactor >= 1.15`, `oosNetExpectancy > 0`
  - `maxDrawdown <= 0.20` (both overall and OOS)
  - `walkForwardPositiveRatio >= 0.50`
  - `>= 2/4` (ideally `>= 3/4`) symbols with positive net expectancy
  - No isolated parameter peak (`>= 3/5` neighbors positive on train)
- **Failure Conditions (Any Triggers Rejection):**  
  - OOS net expectancy `<= 0` or OOS PF `< 1.15`
  - `maxDrawdown > 0.20`
  - Positive performance concentrated in a single symbol or single regime
  - Insufficient sample (`< 100` total or `< 30` OOS trades) after frozen dataset run

---

## 3. Authorization Gate

No optimization, backfill expansion, or strategy configuration change will be executed until explicit user authorization is granted.
