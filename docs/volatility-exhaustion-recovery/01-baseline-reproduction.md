# 01 — Baseline Reproduction and Integrity Audit

**Date:** 2026-11-21  
**Branch:** `research/volatility-exhaustion-cluster-risk` (branched from `research/advanced-market-behaviour-alpha` @ `d1f6bdf`)  
**Dataset:** `extended_crypto_19_dataset_v2.json` (`304,304` candles, `19` symbols × `4` timeframes)  
**Dataset SHA-256:** `b1aaea032388c82baafb9759247f5e42e878f4be77cbdcbd0b6f1127931459c6` (verified unmodified)

---

## 1. Exact Baseline Reproduction (`MB-VOLATILITY-01:1h_LONG`)

Authoritative TypeScript `outcome-v3` (`COST_MODELS["cost-v2-20bps"]`, `15m` LTF collision resolution, chronological portfolio `$10,000`, `1%` risk/trade, max `5` concurrent, `1` per symbol, `2`-loss `12h` cooldown, `90d/30d/30d` rolling walk-forward with `24h` embargo):

| Metric | Frozen Reference | Reproduced Value | Match |
| --- | ---: | ---: | --- |
| Input Signals | 312 | 312 | Exact |
| Resolved Non-Ambiguous Trades | 311 | 311 | Exact |
| Portfolio-Accepted Trades | 183 | 183 | Exact |
| OOS Accepted Trades | 57 | 57 | Exact |
| Effective Sample Size (`N_eff`) | 87 | 87 | Exact |
| Dependence Clusters | 78 | 78 | Exact |
| Full Net Profit Factor | 1.1790 | 1.1790 | Exact |
| Average Net R | +0.0894R | +0.0894R | Exact |
| Compounded Return | +16.24% | +16.24% | Exact |
| OOS Net Profit Factor | 1.6581 | 1.6581 | Exact |
| OOS Average Net R | +0.2834R | +0.2834R | Exact |
| OOS Max Drawdown | 11.29% | 11.2861% | Exact |
| Full Max Drawdown | 27.58% | 27.5828% | Exact |
| Positive Rolling WF Folds | 5 / 7 (71.43%) | 5 / 7 (71.43%) | Exact |
| Median WF Test PF | 2.1089 | 2.1089 | Exact |
| Positive Symbols | 11 / 19 | 11 / 19 | Exact |
| Largest Symbol Share | 27.72% | 27.72% | Exact |
| Cluster Bootstrap 95% CI | [-0.1134R, +0.3591R] | [-0.1134, 0.3591] | Exact |
| Statistically Sig. (Multiple Testing) | `false` | `false` | Exact |
| Qualification Status | `RESEARCH_CANDIDATE` | `RESEARCH_CANDIDATE` | Exact |
| `autoApproveAllowed` | `false` | `false` | Exact |

---

## 2. Verdict
**`BASELINE_REPRODUCED_EXACTLY` (`0` unresolved discrepancies).** Proceed to Phase 1 (Crash Cluster Intelligence).
