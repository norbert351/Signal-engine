# 05 — Milestone 6.4: Market Regime Generalization Report

**Experiment ID:** `EXP-08-FORWARD-SHADOW-V1`  
**Forward Sample:** `0` trades (`INSUFFICIENT_EVIDENCE` until forward collection begins).

---

## Pre-Registered Confirmatory Comparisons (Registered Prior to Forward Observation)
1. `NON_BTC_ALT` (`2.1209` historical PF) vs `BTC_LED` (`0.8456` historical PF).
2. `MODERATE`/`HIGH` (`2.10–2.42` historical PF) vs `EXTREME` (`0.3530` historical PF) shock severity.
3. `WEAK_DOWNTREND` (`1.6338` PF) vs `STRONG_DOWNTREND` (`0.9519` PF).
4. `BULLISH_STRUCTURE` (`2.0750` PF) vs `BEARISH_STRUCTURE` (`0.8825` PF).
5. `1st` vs `2nd` entry within a cluster.
6. Fast vs slow volatility normalization (`regime-transition-v1`).

All causal regime, transition, and shock-origin snapshots are persisted per signal by `forward-shadow-engine.ts` without modifying `EXP-08` entry rules.
