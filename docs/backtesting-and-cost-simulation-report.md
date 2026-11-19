# Backtesting & Realistic Cost Simulation Report

**Date:** 2026-11-19  
**Engine:** `services/research/signal_engine_research/` (`backtest.py`, `engine.py`, `models.py`, `data_integrity.py`, `api.py`)

---

## 1. Implemented Capabilities

1. **Data Integrity & Dataset Versioning (`data_integrity.py`):**
   - `validate_dataset()` checks duplicate timestamps, missing intervals, invalid OHLC bounds (`high >= max(open, close, low)`, `low <= min(open, close, high)`), invalid/non-monotonic timestamps, incomplete candles, and >25% outlier jumps.
   - Assigns deterministic SHA-256 `dataset_version` hashes and `dataQualityStatus` (`VALID` | `DEGRADED` | `INVALID`).
   - `classify_bar_regimes()` tags each bar without lookahead into `trending_bull`, `trending_bear`, `ranging`, `high_volatility`, or `low_volatility`.

2. **Execution Realism & Ambiguity (`backtest.py`):**
   - Market-entry (next-bar open) and limit-entry (`entry_type="limit"`, filling only when `entry_bar.low <= limit_price <= entry_bar.high`, tracking missed entries).
   - Conservative stop-first resolution on same-candle SL/TP overlap, explicitly recording `ambiguous_bar = True` and `ambiguous_bars` count.
   - Gap-through-stop adverse execution (`gap_sl_slippage = True` when `future.open` gaps beyond `setup.stop`).
   - Per-trade cost and R-multiple attribution: `market_entry`, `market_exit`, `entry_cost`, `exit_cost`, `total_cost`, `gross_r`, `net_r`, `cost_pct_of_risk`, `gross_pnl`, `net_pnl` (scaled by `risk_fraction`).

3. **Configurable Cost Scenarios (`models.py`):**
   - `optimistic`: `fee=2bps`, `spread=1bps`, `slippage=1bps`, `funding=0.5bps/8h`
   - `base`: `fee=5bps`, `spread=2bps`, `slippage=3bps`, `funding=1bps/8h`
   - `conservative`: `fee=6bps`, `spread=4bps`, `slippage=6bps`, `funding=2bps/8h`
   - `stress`: `fee=10bps`, `spread=8bps`, `slippage=12bps`, `funding=4bps/8h`

4. **Leakage Prevention & Purged Walk-Forward (`backtest.py`):**
   - `chronological_split()` (60% train / 20% validation / 20% OOS, never shuffled).
   - `purged_walk_forward()` with explicit `purge_bars=5` and `embargo_bars=5` separating anchored training windows from OOS test windows.

---

## 2. Numerical Example: Gross vs. Net Cost Erosion (Real Staging Candles)

Across 12 crypto perpetual datasets (`BTCUSDT`, `ETHUSDT`, `BNBUSDT`, `SOLUSDT` × `15m` [30d], `1h` [90d], `4h` [180d]):

| Candidate | Trades | Gross PF | Gross Net Return | Base Cost Drag | Base Net Return | Base Net PF | Conservative Net Return | Stress Net Return |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| `CTB-SR-PIN-ENGULF` | 828 | 1.1304 | +47.82% | 1.4584 | **-65.68%** | 0.7944 | -84.56% | -97.77% |
| `WADE-SWEEP-BMS` | 226 | 1.3407 | +115.56% | 0.4346 | **+39.96%** | 1.1703 | +8.70% | -40.34% |
| `EMP-DAY-1` (`15m`,`1h`) | 215 | 1.1521 | +27.34% | 0.3573 | **-11.18%** | 1.0090 | -26.44% | -53.78% |

**Key Takeaway:** High-frequency `15m` setups (`CTB-SR-PIN-ENGULF` with 828 trades) appear profitable gross (`+47.82%`, PF `1.1304`) but turn deeply negative (`-65.68%`, PF `0.7944`) once realistic taker fees, spread, slippage, and funding are applied.
