# WADE-SWEEP-BMS Position Sizing and Portfolio Risk Analysis

**Engine:** `2.0.0-portfolio-integrity` ([backtest.py](file:///home/deploy/Signal-engine/services/research/signal_engine_research/backtest.py))  
**Cost Engine:** [engine.py](file:///home/deploy/Signal-engine/services/research/signal_engine_research/engine.py)

---

## 1. Verification of Corrected Backtesting Formulas

Inspection of [backtest.py](file:///home/deploy/Signal-engine/services/research/signal_engine_research/backtest.py) and [engine.py](file:///home/deploy/Signal-engine/services/research/signal_engine_research/engine.py) confirms three strictly separated metric categories:

1. **Un-sized price-return metrics (`summary["unsized"]`):** Computed from `Trade.net_return` and `Trade.gross_return` at `1x` notional exposure per trade, chronologically sorted by `(entry_time, exit_time)`. Independent of `risk_fraction`.
2. **Position-sized portfolio metrics (`summary["position_sized"]`):**
   - $\text{net\_r}_i = \frac{\text{net\_return}_i}{\text{stop\_distance\_pct}_i}$, $\text{net\_pnl}_i = \text{net\_r}_i \times \text{risk\_fraction}_i$ (and analogously for `gross_pnl_i`).
   - `position_sized.net_expectancy` $= \frac{1}{N}\sum_{i=1}^N \text{net\_pnl}_i$.
   - `position_sized.profit_factor` $= \frac{\sum_{\text{net\_pnl}_i > 0} \text{net\_pnl}_i}{\left|\sum_{\text{net\_pnl}_i < 0} \text{net\_pnl}_i\right|}$.
   - **Chronological Portfolio Equity (`_compute_chronological_portfolio_equity`):** Starts at $E_0 = 1.0$. Events `(ts, kind, idx)` process exits (`kind=-1`) before entries (`kind=1`) at identical timestamps. Each trade $i$ anchors its size to realized equity $E_{\text{entry}, i}$ at `entry_time` (zero lookahead; concurrent open trades do not compound off unrealized/future exits). At `exit_time`, $E \leftarrow \max(0, E + E_{\text{entry}, i} \times \text{net\_pnl}_i)$.
   - **Max Drawdown & Durations:** `max_drawdown` $= \max_t \frac{\text{peak}_t - E_t}{\text{peak}_t}$; `drawdown_duration_hours` = longest peak-to-recovery (or peak-to-end) span in hours; `recovery_duration_hours` = longest completed peak-to-new-peak span in hours.
   - **Sharpe & Sortino (`_compute_return_stats`):** Per-trade non-annualized statistics $\frac{\mu}{\sigma}\sqrt{N}$ and $\frac{\mu}{\sigma_{\text{down}}}\sqrt{N}$ where $\sigma_{\text{down}} = \sqrt{\frac{1}{N}\sum \min(v_i, 0)^2}$. (Appropriate for comparing per-trade risk-adjusted consistency across variants, though not calendar-annualized.)
3. **Risk-unit metrics (`summary["risk_units"]`):** `cumulative_r` $= \sum \text{net\_r}_i$, `average_r`, `r_profit_factor`, `r_sharpe_ratio` — invariant to `risk_fraction`.

---

## 2. Portfolio Risk & Exposure Diagnostics Across All Seven Experiments

| Experiment | Sized Max DD | Unsized Max DD | DD Dur (h) | Rec Dur (h) | Max Conc Pos | Avg Conc Pos | Max Same Dir | Max Agg Open Risk | Avg Agg Open Risk | Max Sym Conc | Mean / Max Implied Lev | Sized Sharpe / Sortino |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `BASE` | 29.82% | 54.91% | 2192.75 | 864.00 | 12 | 4.914 | 9 | 12.00% | 4.91% | 3 | 0.791x / 3.469x | 0.090 / 0.156 |
| `H1` | 29.50% | 54.91% | 2069.75 | 864.00 | 12 | 4.914 | 9 | 10.76% | 3.05% | 3 | 0.850x / 4.163x | 0.015 / 0.025 |
| `H2` | 20.20% | 54.91% | 2192.75 | 864.00 | 12 | 4.914 | 9 | 8.00% | 3.50% | 3 | 0.340x / 2.859x | -0.317 / -0.532 |
| `H3` | 29.60% | 40.18% | 1884.00 | 1975.00 | 11 | 3.413 | 10 | 11.00% | 3.41% | 3 | 0.888x / 3.748x | 0.862 / 1.540 |
| `H4` | 24.92% | 51.80% | 1870.75 | 864.00 | 4 | 2.672 | 2 | 4.00% | 2.67% | 1 | 0.801x / 3.469x | -0.650 / -1.072 |
| `H5` | 25.64% | 48.00% | 2085.00 | 2086.25 | 11 | 4.206 | 9 | 11.00% | 4.21% | 3 | 0.785x / 2.706x | 0.684 / 1.220 |
| `H6` | 29.04% | 56.47% | 2192.75 | 864.00 | 11 | 4.724 | 8 | 11.00% | 4.72% | 3 | 0.510x / 1.231x | 0.035 / 0.062 |

---

## 3. Symbol Exposure Concentration (Trade Share / Risk Share)

- `BASE`: `BNBUSDT` 27.8% / 27.8%, `BTCUSDT` 27.3% / 27.3%, `ETHUSDT` 20.3% / 20.3%, `SOLUSDT` 24.7% / 24.7%.
- `H1`: `BTCUSDT` risk share rises to `30.5%` (vs `27.3%` trade share) while `SOLUSDT` (the best-performing symbol) drops to `22.4%` risk share (vs `24.7%` trade share), explaining why volatility-scaling slightly hurt `H1` expectancy.
- `H2`: Throttles `risk_fraction` to `0.50x`/`0.25x` during the long `2192.75h` drawdown, cutting `max_agg_open_risk` to `8.00%` and `sized_max_dd` to `20.20%`, but locking in losses at reduced size so subsequent recoveries cannot offset them (`compounded_return = -4.95%`).
- `H4`: Caps concurrency at `4` positions (`max_same_dir=2`, `max_sym_conc=1`, `max_agg_open_risk=4.00%`), but `BTCUSDT` rises to `33.9%` of trades and `SOLUSDT` drops to `22.3%`, degrading `sized_PF` to `0.8790`.
- `H3` & `H5`: Both still allow up to `11` concurrent positions (`9–10` same direction, `11.00%` aggregate open risk) and `1,884–2,086h` drawdown/recovery durations, resulting in `29.60%` (`H3`) and `25.64%` (`H5`) portfolio drawdowns.
