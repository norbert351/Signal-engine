# 09 — Statistical and Portfolio Risk Analysis

---

## 1. Correlated Clustering & Effective Sample Size
Crypto perpetuals exhibit `0.733` median `1h` return correlation to `BTCUSDT`. Consequently, raw trade counts overstate independent evidence:
- **`MB-VOLATILITY-01:1h_LONG`:** `311` resolved trades collapse into **`78` time-clusters**, yielding **`N_eff = 87`** (`28.0%` of raw trades).
  - Cluster-bootstrap mean net R: `+0.1229R`, 95% CI `[-0.1134R, +0.3591R]`.
  - Under Bonferroni $\alpha = 0.008333$ (`6` hypothesis families), `statisticallySignificantAfterMultipleTesting = false`.
- **`MB-VOLATILITY-02:4h_BOTH`:** `152` resolved trades collapse into `109` clusters (`N_eff = 111`, `73.0%` of raw trades), cluster mean `+0.1045R`, 95% CI `[-0.1639R, +0.3729R]`, `statisticallySignificantAfterMultipleTesting = false`.

---

## 2. Drawdown Mechanism Analysis (`MB-VOLATILITY-01:1h_LONG`)
Why did `MB-VOLATILITY-01:1h_LONG` experience `27.58%` portfolio drawdown despite `PF 1.1790` and `5/7` positive walk-forward folds?
1. **Synchronous Crash Entry:** Panic selloffs occur market-wide. In a single crash hour, `5` correlated altcoins simultaneously print `TR >= 2.2 * ATR`, `vol_z >= 2.0`, and `3-bar drop >= 3.0 * ATR`, filling all `5` portfolio slots (`5%` simultaneous equity at risk).
2. **Second-Leg Continuation:** When a macro liquidation event has a secondary leg down within `1–6` hours, all `5` positions stop out together (`-5%` portfolio hit in one event).
3. **Why OOS Max DD Was Only `11.29%`:** The `27.58%` drawdown occurred in an earlier high-stress cluster, whereas the OOS period (`57` accepted trades) achieved `PF 1.6581` with `11.29%` max drawdown.
4. **Structural Risk Implication:** Because panic-reversion signals are inherently clustered (`311` trades -> `78` clusters), portfolio-level **correlated crash exposure** (e.g., capping simultaneous `MB-VOLATILITY-01` positions to `2` or `3` rather than `5`, or scaling per-trade risk by cluster size) is the primary lever to bring max drawdown below `20%` without altering the underlying entry/exit rules.

---

## 3. Why `MB-VOLATILITY-02:4h_BOTH` Failed Rolling Walk-Forward
Although `MB-VOLATILITY-02:4h_BOTH` achieved `PF 1.2322` in the `70/30` pre-screen, rolling `90d/30d/30d` walk-forward revealed **`2/9` positive folds (`22.22%`, median test PF `0.7027`)**:
- `4h` breakout-retest continuation had only ~15 trades per 30-day fold and relied heavily on 2 strong trending windows, failing in choppy/range-bound folds.
