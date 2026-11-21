# 01 — Frozen `EXP-08-COMBINED` Baseline

**Date:** 2026-11-21  
**Branch:** `research/volatility-forward-shadow-generalization` (from `research/volatility-exhaustion-cluster-risk` @ `e5ab4be`)  
**Machine-Readable Manifest:** [exp08-baseline-manifest.json](file:///home/deploy/Signal-engine/artifacts/volatility-forward-shadow/exp08-baseline-manifest.json)

---

## 1. Frozen Configuration (`EXP-08-COMBINED`)
- **Strategy:** `MB-VOLATILITY-01` (`1h`, `LONG`) — 3-bar downside dislocation `<= -3.0 * ATR(14)`, climax bar `TR >= 2.2 * ATR(14)` & `vol_z >= 2.0`, followed by smaller bullish stabilization bar.
- **Stop / Target:** Shock 2-bar low `- 0.5 * ATR(14)`, `1.8R` target, `24`-bar time stop, `cost-v2-20bps`.
- **Cluster & Risk Controls:** `maxConcurrent = 5`, `onePerSymbol = true`, `2`-loss `12h` cooldown, `maxPerCluster = 2`, `clusterRiskBudgetR = 1.50R`, causal ATR% vol sizing `clamp(1.0816 / entryAtrPct, 0.35, 1.00)`.
- **Config Hash:** `b62f70677f206c08` | **Dataset SHA-256:** `b1aaea032388c82baafb9759247f5e42e878f4be77cbdcbd0b6f1127931459c6`.

---

## 2. Verified Baseline Reproduction (`outcome-v3`)

| Metric | Frozen Reference | Reproduced | Match |
| --- | ---: | ---: | --- |
| Accepted Trades / Rejected | 118 / 193 | 118 / 193 | Exact |
| Full Net PF / Avg Net R | 1.1701 / +0.0863R | 1.1701 / +0.0863R | Exact |
| Compounded Return / Max DD | +8.86% / 15.93% | +8.86% / 15.9341% | Exact |
| OOS70 PF / Rolling WF | 1.6095 / 4/7 | 1.6095 / 4/7 | Exact |
| Train / Val / Untouched Test PF | 0.8666 / 2.4193 / 1.0226 | 0.8666 / 2.4193 / 1.0226 | Exact |
| Cluster CI95 / Block CI95 | [-0.1991, +0.3026] / [-0.1864, +0.4498] | [-0.1991, +0.3026] / [-0.1864, +0.4498] | Exact |
| Statistical Sig. (Multiple Testing) | `false` | `false` | Exact |
| Research Status | `RESEARCH_CANDIDATE` | `RESEARCH_CANDIDATE` | Exact |
