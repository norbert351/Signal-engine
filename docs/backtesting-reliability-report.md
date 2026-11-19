# Backtesting Reliability Report

**Date:** 2026-11-19  
**Engine:** [backtest.py](file:///home/deploy/Signal-engine/services/research/signal_engine_research/backtest.py), [models.py](file:///home/deploy/Signal-engine/services/research/signal_engine_research/models.py), [data_integrity.py](file:///home/deploy/Signal-engine/services/research/signal_engine_research/data_integrity.py)  
**Test Suite:** [test_backtest_reliability.py](file:///home/deploy/Signal-engine/services/research/tests/test_backtest_reliability.py), [test_backtest.py](file:///home/deploy/Signal-engine/services/research/tests/test_backtest.py)

---

## 1. Execution & Reliability Guarantees

1. **No-Lookahead Entry & Exit Ordering:** Signals are evaluated strictly on completed bars (`complete=True`), and market entries execute at the next bar's open (`entry_bar.open`) adjusted for half-spread and slippage. Limit entries (`entry_type="limit"`) fill only if `entry_bar.low <= limit_price <= entry_bar.high`; unfilled setups are excluded rather than assumed filled.
2. **Conservative Same-Candle Ambiguity:** When both SL and TP are reachable inside the same OHLC bar, `simulate()` resolves stop-loss first and records `ambiguous_bar = True` on the trade and `ambiguous_bars` in `summarize()`.
3. **Gap-Through-Stop Handling:** If `future.open` opens beyond `setup.stop`, exit executes at `future.open` with adverse slippage (`gap_sl_slippage = True`, `gap_stop_trades` tracked).
4. **Risk-Scaled Position Sizing & Per-Trade R Attribution:** `Setup.risk_fraction` scales PnL/equity. Every `Trade` records `market_entry`, `market_exit`, `entry_cost`, `exit_cost`, `total_cost`, `gross_pnl`, `net_pnl`, `gross_r`, `net_r`, and `cost_pct_of_risk`.
5. **Chronological Splits & Purged Walk-Forward:** `chronological_split()` partitions strictly in time (60% train / 20% validation / 20% OOS, never shuffled). `purged_walk_forward()` enforces `purge_bars=5` and `embargo_bars=5` between anchored training windows and OOS folds.
6. **Reproducibility:** Every run records `dataset_version` (SHA-256), `strategy_key`, `implementation_version`, `cost_model` preset, and deterministic summary metrics.

---

## 2. Configurable Cost Scenarios (`COST_SCENARIOS`)

| Scenario | Fee / Side | Spread | Slippage | Funding / 8h |
|---|---:|---:|---:|---:|
| `optimistic` | 2 bps | 1 bps | 1 bps | 0.5 bps |
| `base` | 5 bps | 2 bps | 3 bps | 1.0 bps |
| `conservative` | 6 bps | 4 bps | 6 bps | 2.0 bps |
| `stress` | 10 bps | 8 bps | 12 bps | 4.0 bps |

---

## 3. Verified Gross-to-Net Cost Erosion (Real Staging Candles, `15m`/`1h`/`4h`)

| Strategy | Scenario | Trades | Win Rate | Gross Return | Net Return | Net PF | Max DD | Total Costs | Ambiguous Bars |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| `ctb-sr-pin-engulf` | `optimistic` | 830 | 35.18% | +46.00% | -17.06% | 0.9790 | 37.72% | 0.5649 | 4 |
| `ctb-sr-pin-engulf` | `base` | 830 | 33.13% | +46.00% | **-66.22%** | 0.7918 | 73.66% | 1.4618 | 4 |
| `ctb-sr-pin-engulf` | `conservative` | 830 | 29.88% | +46.00% | -84.83% | 0.6623 | 88.07% | 2.2597 | 4 |
| `ctb-sr-pin-engulf` | `stress` | 830 | 25.06% | +46.00% | -97.81% | 0.4450 | 98.24% | 4.1874 | 4 |
| `wade-sweep-bms` | `optimistic` | 226 | 36.73% | +117.40% | +83.30% | 1.2725 | 37.17% | 0.1722 | 0 |
| `wade-sweep-bms` | `base` | 226 | 36.73% | +117.40% | **+41.14%** | 1.1731 | 43.21% | 0.4347 | 0 |
| `wade-sweep-bms` | `conservative` | 226 | 35.40% | +117.40% | +9.61% | 1.0865 | 51.68% | 0.6887 | 0 |
| `wade-sweep-bms` | `stress` | 226 | 33.19% | +117.40% | -39.86% | 0.9133 | 73.34% | 1.2869 | 0 |

---

## 4. Verification

All 48 Python tests in `services/research/tests/` passed (`48 passed in 4.85s` in `signal-engine-staging-research:local`), covering limit-fill rejection, same-candle stop-first ambiguity, gap-through-stop execution, spread/commission/slippage/funding math, `risk_fraction` scaling, R-multiple attribution, dataset integrity rejection, and purged+embargoed walk-forward splits.
