# Backtesting Position Sizing Correction Report

**Branch:** `fix/backtesting-portfolio-integrity`  
**Engine Version:** `2.0.0-portfolio-integrity`  
**Module:** [services/research/signal_engine_research/backtest.py](file:///home/deploy/Signal-engine/services/research/signal_engine_research/backtest.py)  
**Date:** 2026-11-19

---

## 1. Root Cause of the H1 (`VOLSIZE`) Defect

In the prior engine (`1.x`), `simulate()` used `Setup.risk_fraction` solely to populate `Trade.gross_pnl` and `Trade.net_pnl`:
$$\text{net\_pnl} = \text{net\_r} \times \text{risk\_fraction}, \quad \text{net\_r} = \frac{\text{net\_return}}{\text{stop\_distance\_pct}}$$

However, `summarize(trades)` computed **all** reported metrics (`profit_factor`, `net_expectancy`, `gross_expectancy`, `net_return`, `gross_return`, `max_drawdown`, `sharpe_ratio`, `sortino_ratio`, `recovery_factor`) exclusively from `Trade.net_return` and `Trade.gross_return` (unleveraged `1x` notional price returns). `Trade.net_pnl`, `Trade.gross_pnl`, and `Setup.risk_fraction` were never read by `summarize()`.

As a result, any experiment that modified `Setup.risk_fraction` (such as `EXP-WADE-H1`, `WADE-SWEEP-BMS-H1-VOLSIZE`) produced **bit-for-bit identical** reported metrics to `EXP-WADE-BASE`.

---

## 2. Separated Reporting Architecture (`v2.0.0-portfolio-integrity`)

`Trade` now records `risk_fraction` and `stop_distance_pct` directly. `summarize(trades)` enforces chronological sorting and reports three strictly separated metric blocks plus portfolio diagnostics (never mixing un-sized returns with position-sized PnL):

### A. Un-Sized Price-Return Performance (`summary["unsized"]`)
Measures raw asset-level trade quality at `1x` notional exposure per trade:
- `net_return_i` = `(exit - entry) / entry - total_cost` (for long; inverted for short)
- `unsized.net_expectancy` = $\frac{1}{N}\sum_{i=1}^N \text{net\_return}_i$
- `unsized.profit_factor` = $\frac{\sum_{\text{net\_return}_i > 0} \text{net\_return}_i}{\left|\sum_{\text{net\_return}_i < 0} \text{net\_return}_i\right|}$
- `unsized.net_return` = $\prod_{i=1}^N (1 + \text{net\_return}_i) - 1$ (chronological order)
- `unsized.max_drawdown` = $\max_t \frac{\text{peak}_t - \text{equity}_t}{\text{peak}_t}$ on chronological `net_return` equity
- `unsized.sharpe_ratio`, `unsized.sortino_ratio` = per-trade $\frac{\mu}{\sigma}\sqrt{N}$ and $\frac{\mu}{\sigma_{\text{down}}}\sqrt{N}$

### B. Position-Sized Portfolio PnL (`summary["position_sized"]`)
Measures actual capital-weighted performance using `Trade.net_pnl` and `Trade.gross_pnl`:
- `position_sized.net_expectancy` = $\frac{1}{N}\sum_{i=1}^N \text{net\_pnl}_i$
- `position_sized.gross_expectancy` = $\frac{1}{N}\sum_{i=1}^N \text{gross\_pnl}_i$
- `position_sized.profit_factor` = $\frac{\sum_{\text{net\_pnl}_i > 0} \text{net\_pnl}_i}{\left|\sum_{\text{net\_pnl}_i < 0} \text{net\_pnl}_i\right|}$
- `position_sized.net_pnl_sum` = $\sum_{i=1}^N \text{net\_pnl}_i$, `position_sized.gross_pnl_sum` = $\sum_{i=1}^N \text{gross\_pnl}_i$
- `position_sized.compounded_return`, `position_sized.max_drawdown`, `position_sized.peak_equity`, `position_sized.trough_equity`, `position_sized.drawdown_duration_hours`, `position_sized.recovery_duration_hours` = computed on the zero-lookahead chronological portfolio equity timeline (`_compute_chronological_portfolio_equity`).
- `position_sized.sharpe_ratio`, `position_sized.sortino_ratio`, `position_sized.recovery_factor` = computed on `net_pnl` distribution and portfolio compounded return / max drawdown.

### C. Risk-Unit Performance in R (`summary["risk_units"]`)
Measures pure risk-normalized edge independent of `risk_fraction`:
- `risk_units.average_r` = $\frac{1}{N}\sum_{i=1}^N \text{net\_r}_i$, `risk_units.gross_average_r` = $\frac{1}{N}\sum_{i=1}^N \text{gross\_r}_i$
- `risk_units.cumulative_r` = $\sum_{i=1}^N \text{net\_r}_i$, `risk_units.gross_cumulative_r` = $\sum_{i=1}^N \text{gross\_r}_i$
- `risk_units.r_profit_factor`, `risk_units.r_sharpe_ratio` = computed on `net_r`.

### D. Portfolio Risk Diagnostics (`summary["portfolio_diagnostics"]`)
- `avg_risk_fraction`, `max_risk_fraction`
- `mean_implied_leverage`, `max_implied_leverage` where $\text{implied\_leverage}_i = \frac{\text{risk\_fraction}_i}{\text{stop\_distance\_pct}_i}$
- `max_concurrent_positions`, `avg_concurrent_positions`, `max_same_direction_exposure`, `max_aggregate_open_risk`, `avg_aggregate_open_risk`, `max_symbol_concurrent`, `symbol_concentration`

---

## 3. Verification

Verified by unit & regression tests in [test_portfolio_integrity.py](file:///home/deploy/Signal-engine/services/research/tests/test_portfolio_integrity.py):
- `test_position_sized_pnl_differs_from_unsized_returns_and_r_units` confirms that varying `risk_fraction` (`0.02` vs `0.005`) changes `position_sized.profit_factor` (`4.0`) and `position_sized.net_expectancy` (`+0.0075`) while leaving `unsized` (`PF 1.0`, `exp 0`) and `risk_units` (`average_r 0`) invariant.
