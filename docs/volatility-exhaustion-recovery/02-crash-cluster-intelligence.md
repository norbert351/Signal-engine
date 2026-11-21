# 02 — Crash and Volatility Shock Cluster Intelligence

**Implementation:** [crash-cluster.ts](file:///home/deploy/Signal-engine/packages/core/src/crash-cluster.ts) (`crash-cluster-v1`)  
**Unit & Causality Tests:** [crash-cluster-risk.spec.ts](file:///home/deploy/Signal-engine/packages/core/src/crash-cluster-risk.spec.ts)

---

## 1. Causal Shock Detection & Clustering Design
- **Strictly Causal Features (`computeCausalShockFeatures`):** Uses only closed candles `closeTime <= evaluationTimestamp`:
  - `atrPct` (`ATR(14) / close * 100`)
  - `rangeAtrRatio` (`(high - low) / ATR(14)`)
  - `threeBarReturnAtr` (`(close[t] - close[t-3]) / ATR(14)`)
  - `btcCorrelation60` (trailing 60-bar Pearson return correlation vs `BTCUSDT`)
  - `btcLedShock` (`BTCUSDT` 3-bar return `<= -2.0 * ATR(14)`)
- **Causal Chronological Grouping (`assignCausalShockClusters`):**
  - Groups events within a `4h` trailing window (`windowMs = 14,400,000`) ONLY when they share shock direction AND either `btcLedShock` is true or `btcCorrelation60 >= 0.45`. Unrelated low-correlation events remain isolated singletons (`ISOLATED_SHOCK_SINGLETON`).
  - Deterministic `clusterId` (`clu_<sha256[:20]>`) and `featureSnapshotHash`.
  - Lifecycle states: `DETECTED` -> `FORMING` -> `CONFIRMED` -> `ACTIVE` -> `COOLDOWN` -> `EXPIRED` / `INVALIDATED`.
  - Severity (`LOW`, `MODERATE`, `HIGH`, `EXTREME`) derived from training-partition ATR% percentiles (`0.9%`, `1.5%`, `2.3%`) and member breadth, never tuned on OOS.

---

## 2. Observed Cluster Diagnostics (`MB-VOLATILITY-01:1h_LONG`, `311` Trades)
- **Total Causal Clusters Formed:** `76`
- **BTC-Led Clusters:** `40 / 76` (`52.63%`)
- **Severity Distribution:**
  - `EXTREME`: `16` clusters
  - `HIGH`: `22` clusters
  - `MODERATE`: `21` clusters
  - `LOW`: `17` clusters
