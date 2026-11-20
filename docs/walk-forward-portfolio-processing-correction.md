# Walk-Forward Portfolio Processing Correction Report

**Branch:** `fix/backtesting-portfolio-integrity`  
**Engine Version:** `2.0.0-portfolio-integrity`  
**Module:** [services/research/signal_engine_research/backtest.py](file:///home/deploy/Signal-engine/services/research/signal_engine_research/backtest.py)  
**Date:** 2026-11-19

---

## 1. Defect Identified in `purged_walk_forward`

In `v1.x` ([run_experiments.py](file:///home/deploy/.gemini/antigravity-cli/brain/577af3aa-6c6c-4163-ad62-d9a91b75d769/scratch/run_experiments.py#L155-L168)), `purged_walk_forward(bars, filtered, cost_model, ...)` was called per `(symbol, timeframe)` dataset **before** portfolio-level `trade_post_fn` (H2 drawdown throttling and H4 anti-overlap filtering) was applied.

Consequently:
- `EXP-WADE-H2` (`DDLIMIT`) and `EXP-WADE-H4` (`ANTIOVERLAP`) reported **unmodified `BASE` walk-forward metrics** (`20/48 = 0.4167`), rather than evaluating the actual candidate variant inside each fold.

---

## 2. Correction Implemented

1. **Single-stream `purged_walk_forward(..., trade_post_fn=None)`:**  
   Accepts an optional `trade_post_fn: Callable[[list[Trade]], list[Trade]] | None` and applies it **independently** to `train_trades` and `test_trades` inside each fold, preserving `purge_bars` and `embargo_bars` gaps with zero train-to-test leakage.
2. **Multi-stream `purged_walk_forward_portfolio(dataset_streams, costs, folds=4, purge_bars=5, embargo_bars=5, trade_post_fn=None)`:**  
   For portfolio-level variants (such as H2 drawdown throttling and H4 cross-symbol/cross-timeframe anti-overlap):
   - Generates purged & embargoed `train_seg` / `test_seg` per `(bars, setups)` stream.
   - Pools `train_trades` across all streams for fold $k$ and applies `trade_post_fn` strictly within fold $k$'s train trades.
   - Pools `test_trades` across all streams for fold $k$ and applies `trade_post_fn` strictly within fold $k$'s test trades.
   - Summarizes both `train` and `test` using the corrected `v2.0.0` `summarize()`.

---

## 3. Verification

Verified in [test_portfolio_integrity.py](file:///home/deploy/Signal-engine/services/research/tests/test_portfolio_integrity.py):
- `test_purged_walk_forward_and_portfolio_apply_h2_and_h4_post_processing_without_leakage` proves:
  - H2 drawdown throttling reduces per-fold `position_sized.net_pnl_sum` in `purged_walk_forward`.
  - H4 anti-overlap reduces per-fold trade count and caps `max_concurrent_positions <= 1` in `purged_walk_forward_portfolio`.
  - All folds preserve `trainEnd < testStart` with full purge + embargo separation.
