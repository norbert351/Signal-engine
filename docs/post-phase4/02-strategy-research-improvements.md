# 02 — Strategy Research Improvements (`v2` Pre-Registered Hypotheses)

**Pre-Registered Specs:** [crypto_strategy_v2_specs.json](file:///home/deploy/Signal-engine/research/crypto_strategy_v2_specs.json) (`4/4` frozen before backtest)  
**Raw Results:** [crypto_kb_v2_qualification_results.json](file:///home/deploy/Signal-engine/research/crypto_kb_v2_qualification_results.json)  
**Parity:** `CRYPTO_KB_V2_PARITY_OK` (`16/16` fixtures, `4/4` strategies, `0` mismatches)

---

## 1. Targeted Improvements Grounded in Knowledge Base

1. **Drop `15m` LTF variants:** `20–30 bps` costs consumed `0.20R–0.45R` per trade on `15m` stops. Focus exclusively on `1h` with `4h` HTF context.
2. **4h Trend-Separation Filter (`|EMA_fast - EMA_slow| >= 0.75 * ATR_4h`):** Prevents `1h` trend strategies from trading during sideways chop where EMAs are tangled.
3. **ATR-Normalized Stop Comparison (`0.5*ATR` structure buffer vs `1.5*ATR` EmperorBTC stop):** Reduces premature wick stop-outs.

---

## 2. `v2` Qualification Results (All 19 Crypto Symbols, `cost-v2-20bps` & `cost-v3-30bps`)

| Strategy ID | `specHash` | Trades (OOS) | `N_eff` | `train+val` Exp | OOS PF | Overall PF (`20bps` / `30bps`) | Max DD | Cluster 95% CI | WF Pos | Tier |
|---|---|---|---|---|---|---|---|---|---|---|
| `KB-MS-BOS-RETEST-1H-V2` | `12b72bcbd457259c` | 607 (277) | 257 | -0.1305R | 1.9790 | 1.2179 / 1.1088 | 28.27% | [-0.1423, +0.1452] | 0.50 | **DISABLED** |
| `KB-MS-BOS-RETEST-1H-ATR-V2` | `c30386a069bf4499` | 643 (287) | 273 | -0.0797R | 1.4513 | 1.1057 / 0.9828 | 30.10% | [-0.0964, +0.2064] | 0.50 | **DISABLED** |
| `KB-EMP-EMA-PULLBACK-1H-V2` | `ed5bb7852835d48c` | 1,208 (517) | 411 | -0.1396R | 1.3482 | 1.0039 / 0.8874 | 35.80% | [-0.2174, +0.0238] | 0.50 | **DISABLED** |
| `KB-OB-FVG-CHOCH-1H-V2` | `6534616487893281` | 178 (84) | 95 | -0.2441R | 1.2542 | 0.8946 / 0.8012 | 22.59% | [-0.2619, +0.2295] | 0.25 | **DISABLED** |

---

## 3. Honest Conclusion

While the 4h trend-separation filter and wider ATR stops **materially improved overall PF and reduced max drawdown** compared to `v1` (`KB-MS-BOS-RETEST-1H-V2` reached `Overall PF=1.2179` and `OOS PF=1.9790`), **all 4 `v2` variants still had negative cost-adjusted expectancy on `train+validation`** (`-0.0797R` to `-0.2441R`) and max DD `> 20%`.  
**`0/4` `v2` variants passed `SHADOW` or `EXPERIMENTAL` gates.** All remain **`DISABLED`**.
