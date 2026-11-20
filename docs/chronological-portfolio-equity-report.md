# Chronological Portfolio Equity & Overlap Accounting Report

**Branch:** `fix/backtesting-portfolio-integrity`  
**Engine Version:** `2.0.0-portfolio-integrity`  
**Module:** [services/research/signal_engine_research/backtest.py](file:///home/deploy/Signal-engine/services/research/signal_engine_research/backtest.py)  
**Date:** 2026-11-19

---

## 1. Concurrency & Order Sensitivity Findings

1. **Single-stream simulation (`simulate()`):**  
   Within a single `(symbol, timeframe)` bar stream, `simulate()` sets `next_available_index = future_index + 1` after an exit, enforcing sequential non-overlapping trades on that stream.
2. **Multi-stream portfolio aggregation:**  
   When trades from multiple `(symbol, timeframe)` streams (`BTCUSDT`, `ETHUSDT`, `BNBUSDT`, `SOLUSDT` × `15m`, `1h`, `4h`) are pooled, positions **overlap heavily in time** (up to `12` concurrent open positions and `9` same-direction positions in `EXP-WADE-BASE`).
3. **Order-dependent drawdown artifact (`42.42%` vs `54.91%`):**  
   Previously, `summarize()` iterated `trades` in input list order. In `EXP-WADE-BASE`, passing dataset-grouped trades (`BNBUSDT` → `BTCUSDT` → `ETHUSDT` → `SOLUSDT`) yielded `max_dd_raw_order = 0.4242` (`42.42%`), whereas chronological `entry_time` order yielded `max_dd_chrono = 0.5491` (`54.91%`).

---

## 2. Portfolio Accounting Model (`_compute_chronological_portfolio_equity`)

`summarize()` now sorts all trades chronologically by `(entry_time, exit_time)` and constructs an event-driven portfolio timeline over all `entry_time` and `exit_time` timestamps (processing exits before entries at identical timestamps):

### Assumptions
1. **Initial Capital:** $E_0 = 1.0$.
2. **Zero-Lookahead Entry Sizing:** At each trade $i$'s `entry_time`, its position size is anchored to the **realized equity available at `entry_time`** ($E_{\text{entry}, i}$). Concurrent open trades do **not** compound off each other's unrealized or future closed PnL.
3. **Exit Realization:** At `exit_time`, realized dollar PnL $\Delta E_i = E_{\text{entry}, i} \times \text{net\_pnl}_i$ is added to `realized_equity` (floored at `0`). (Intra-trade mark-to-market equity between `entry_time` and `exit_time` is not interpolated from closed `Trade` records.)
4. **Drawdown & Duration Metrics:**
   - `peak_equity`: running maximum of `realized_equity` at trade exits ($\ge 1.0$).
   - `trough_equity`: minimum `realized_equity` observed while below `peak_equity`.
   - `max_drawdown`: $\max_t \frac{\text{peak}_t - E_t}{\text{peak}_t}$.
   - `drawdown_duration_hours`: longest elapsed time (in hours) from a peak timestamp to recovery (or end of dataset if unrecovered).
   - `recovery_duration_hours`: longest elapsed time (in hours) for a completed peak-to-new-peak recovery.
5. **Concurrent Exposure Metrics:**
   - `max_concurrent_positions`: peak count of simultaneously open trades.
   - `avg_concurrent_positions`: time-weighted average open trade count over `[first_entry, last_exit]`.
   - `max_same_direction_exposure`: peak count of simultaneously open `long` or `short` trades.
   - `max_aggregate_open_risk`: $\max_t \sum_{a \in \text{active}(t)} \text{risk\_fraction}_a$.
   - `avg_aggregate_open_risk`: time-weighted average aggregate open risk over `[first_entry, last_exit]`.
   - `max_symbol_concurrent` & `symbol_concentration`: peak concurrent trades in one symbol, plus per-symbol share of trades and total risk.

---

## 3. Verification

Verified in [test_portfolio_integrity.py](file:///home/deploy/Signal-engine/services/research/tests/test_portfolio_integrity.py):
- `test_summarize_is_chronologically_order_invariant` confirms identical `max_drawdown` and `compounded_return` regardless of input trade order.
- `test_overlapping_positions_use_entry_equity_and_track_exposure_and_durations` verifies exact `entry_equity` accounting (`0.95` trough, `0.05` DD, `6h` DD duration, `10h` recovery duration, `2` max concurrent, `0.04` max aggregate open risk).
