# 05 — Backtesting & Research Engine Comparison

**Date:** 2026-11-21

---

## 1. 18-Point Technical Comparison

| Criterion | Signal Engine (`outcome-v3` + `portfolio-accounting` + `backtest.py`) | NautilusTrader | Freqtrade | QuantConnect LEAN | vectorbt |
|---|---|---|---|---|---|
| 1. Historical candle replay accuracy | **High** (15m LTF + OHLC) | **Very High** (tick/bar) | **Medium** (bar + detail TF) | **Very High** (tick/bar) | **Low–Med** (vectorized close/OHLC) |
| 2. Timestamp ordering | Strict `openTime` sort + dedupe | Nanosecond monotonic | Bar-index ordered | Strict UTC slice | Array index |
| 3. Look-ahead bias protection | Verified `closeTime <= evalTs` + parity tests | Event-loop causal | Known dataframe lookahead pitfalls | Event-loop causal | Easy to leak accidentally |
| 4. Intrabar SL/TP collision | **LTF resolution + `AMBIGUOUS_INTRABAR`** | Tick/LTF matching | Heuristic / detail TF | Tick/bar model | Approximated |
| 5. Partial exits | **Exact multi-leg (`TP1`/`TP2`/blended R)** | Full order-leg accounting | Custom exit / ROI | Full order-leg | Limited |
| 6. Position sizing | 5 modes (`risk-engine-v1`) | Margin/account models | Stake-amount based | Portfolio construction | Array-based |
| 7. Transaction fees | Versioned `0/10/20/30/50 bps` + tiers | Maker/Taker per venue | Exchange fee rate | Fee models | Flat/array fee |
| 8. Spread & slippage | Explicit + gap extra slippage | Fill models / orderbook | Minimal | Slippage models | Flat slippage |
| 9. Funding costs | 8h perp funding sign-aware | Perp funding module | Futures funding | Margin/carry | Manual |
| 10. Concurrent positions | Chronological caps (`1..N`, `onePerSymbol`) | Full portfolio | `max_open_trades` | Full portfolio | Vectorized |
| 11. Portfolio drawdown | Exit-chronological + event attribution | Full equity curve | Trade-close equity | Full equity curve | Bar-by-bar equity |
| 12. Correlated exposure | Event clusters + `maxPerCluster` | Manual | Pairlocks | Alpha/Risk models | Correlation matrix |
| 13. Walk-forward validation | **Rolling & Expanding (`rolling-walk-forward.ts`)** | Manual | Manual | Manual | Manual |
| 14. Purging & embargo | **Built-in boundary trade purging + embargo** | Manual | None | None | Manual |
| 15. Statistical dependence | **`N_eff`, cluster CI, block bootstrap, Bonferroni** | None | None | None | None |
| 16. Reproducibility | Dataset SHA-256 + `configHash` + DB | Catalog + seed | Config + data | Deterministic | Script-based |
| 17. Processing speed | Moderate (~1–15 min for 304k bars in JS) | **Very Fast** (Rust) | Moderate (Python) | Fast (C#) | **Fastest** (Numba) |
| 18. Resource requirements | Low (runs in 2.9GB free RAM) | Medium–High (Rust build) | Low–Med | High (.NET + Python) | Low–Med |

---

## 2. Verdict

**Keep `outcome-v3`, `portfolio-accounting.ts`, `rolling-walk-forward.ts`, and `dependence-analysis.ts` as the authoritative validation engine.** None of the external engines provide our combination of `AMBIGUOUS_INTRABAR` classification, canonical event deduplication, boundary trade purging, `N_eff` cluster-adjusted inference, and non-lowerable qualification gates. To address JS replay speed (row 17), add a **pure NumPy/Pandas vectorized pre-screener** in `services/research` (without Commons Clause `vectorbt` dependency) backed by **Parquet/PyArrow** storage.
