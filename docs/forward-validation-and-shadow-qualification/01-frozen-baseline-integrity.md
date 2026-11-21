# 01 — Frozen Baseline Integrity (`EXP-08-COMBINED`)

**Date:** 2026-11-21  
**Branch:** `research/forward-validation-and-shadow-qualification` (from `research/volatility-forward-shadow-generalization` @ `3624338`)  
**Manifest:** [exp08-baseline-manifest.json](file:///home/deploy/Signal-engine/artifacts/volatility-forward-shadow/exp08-baseline-manifest.json)

---

## Immutable Verification
- **Strategy Reference:** `MB-VOLATILITY-01:1h_LONG:EXP-08-COMBINED`
- **Frozen Config Hash:** `b62f70677f206c08` (enforced by `evaluateFrozenExp08OnLatestBar`; mismatch aborts signal generation and transitions to `DEGRADED`)
- **Dataset SHA-256:** `b1aaea032388c82baafb9759247f5e42e878f4be77cbdcbd0b6f1127931459c6` (`304,304` candles, `19` symbols, `TONUSDT` excluded)
- **Engines:** `evt-v1`, `crash-cluster-v1`, `regime-v2`, `regime-transition-v1`, `outcome-v3`, `cost-v2-20bps`.
- **Frozen Historical Benchmark:** `118` accepted trades (`193` rejected), Full PF `1.1701`, Avg Net R `+0.0863R`, Compounded `+8.86%`, Max DD `15.93%`, OOS70 PF `1.6095`, Rolling WF `4/7`, Train PF `0.8666`, Val PF `2.4193`, Untouched Test PF `1.0226` (`29` trades), Cluster CI95 `[-0.1991R, +0.3026R]`, Block CI95 `[-0.1864R, +0.4498R]`, `RESEARCH_CANDIDATE`, `autoApproveAllowed=false`.
