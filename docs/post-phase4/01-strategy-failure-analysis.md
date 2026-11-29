# 01 — Comparative Strategy Failure Analysis (All 12 Pre-Registered Variants)

**Source Data:** [crypto_kb_qualification_results.json](file:///home/deploy/Signal-engine/research/crypto_kb_qualification_results.json)  
**Pre-Registered Specs:** [crypto_strategy_specs.json](file:///home/deploy/Signal-engine/research/crypto_strategy_specs.json)  
**Outcome:** `0/12` reached `SHADOW`, `0/12` reached `EXPERIMENTAL`, `0/12` reached `QUALIFIED` (`12/12` remain `DISABLED`).

---

## 1. Complete 12-Variant Comparative Matrix

| Strategy ID | Frozen Hash | TF | Raw Trades (OOS) | `N_eff` (Clusters) | `train+val` Exp | OOS Exp | OOS PF | Overall PF (`20bps` / `30bps`) | Max DD | Cluster 95% CI | WF Pos | Capped Exp (`5` max, `2` dir) | Primary Failure Reasons |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `KB-MS-BOS-RETEST-1H` | `068e5134cf68ba45` | `1h` | 1,031 (372) | 429 (354) | -0.0534R | +0.2936R | 1.6484 | 1.1361 / 1.0177 | 34.57% | [-0.1260, +0.0928] | 0.75 | -0.0629R | `train+val<=0`, `DD>20%`, `CI crosses 0` |
| `KB-MS-BOS-RETEST-4H` | `b0231eab157afd52` | `4h` | 507 (184) | 335 (321) | -0.1266R | +0.0296R | 1.0540 | 0.8695 / 0.7933 | 39.14% | [-0.2355, -0.0052] | 0.25 | -0.0514R | `train+val<=0`, `OOS_PF<1.10`, `DD>20%` |
| `KB-SWEEP-BMS-15M` | `6f623820efdebddf` | `15m` | 1,367 (396) | 364 (217) | -0.2300R | -0.1877R | 0.7193 | 0.6719 / 0.5561 | 95.59% | [-0.3272, -0.1010] | 0.00 | -0.2627R | Cost drag, noise stops, `WF=0` |
| `KB-SWEEP-BMS-1H-ATR` | `0fabcf82ae4f1c57` | `1h` | 1,171 (368) | 466 (385) | -0.1384R | +0.0463R | 1.0758 | 0.8777 / 0.7706 | 68.81% | [-0.2369, -0.0138] | 0.25 | -0.1061R | `train+val<=0`, `OOS_PF<1.10`, `DD>20%` |
| `KB-OB-RTO-DIRECT-1H` | `a7ffa558ce9a85fe` | `1h` | 602 (205) | 310 (275) | -0.1370R | +0.0545R | 1.0908 | 0.8905 / 0.7603 | 43.85% | [-0.2457, +0.0291] | 0.50 | -0.2076R | `train+val<=0`, `OOS_PF<1.10`, `DD>20%` |
| `KB-OB-FVG-CHOCH-1H` | `dc1d174c5b21b90d` | `1h` | 573 (187) | 280 (253) | -0.1735R | +0.1521R | 1.2772 | 0.8912 / 0.7798 | 45.43% | [-0.1977, +0.0832] | 0.50 | -0.1599R | `train+val<=0`, `Ov_PF<1.0`, `DD>20%` |
| `KB-CTB-SR-PIN-1H` | `393317f76d085357` | `1h` | 217 (67) | 140 (129) | -0.2199R | -0.0517R | 0.9169 | 0.7610 / 0.6234 | 38.84% | [-0.4110, -0.0105] | 0.25 | -0.1734R | Tight wick stop + weak S/R filter |
| `KB-CTB-SR-ENGULF-15M` | `56c7cfea00bcb21a` | `15m` | 1,025 (299) | 303 (204) | -0.1594R | -0.3092R | 0.6186 | 0.7275 / 0.5413 | 89.65% | [-0.3902, -0.1087] | 0.25 | -0.2728R | `15m` cost drag + OOS collapse |
| `KB-RAYNER-STAGE-REV-1H` | `b32586739c6a4f4c` | `1h` | 1,338 (386) | 456 (367) | -0.2257R | -0.1502R | 0.7666 | 0.6944 / 0.6253 | 94.08% | [-0.2823, -0.0739] | 0.00 | -0.1595R | Weak base filter + frequent false breaks |
| `KB-RAYNER-STAGE-REV-4H` | `115fe4c9ec577902` | `4h` | 860 (218) | 418 (394) | -0.1042R | -0.4438R | 0.3687 | 0.6794 / 0.6170 | 86.77% | [-0.2816, -0.0794] | 0.25 | -0.0837R | Counter-trend reversals crushed in Nov trend |
| `KB-EMP-EMA-PULLBACK-1H` | `eb2d263e2c4e586d` | `1h` | 1,882 (669) | 586 (437) | -0.2265R | +0.2471R | 1.4659 | 0.9099 / 0.7827 | 77.81% | [-0.2596, -0.0591] | 0.25 | -0.2680R | Over-trading in chop (`TV_exp=-0.2265R`) |
| `KB-EMP-DAY1-15M` | `717f96e28fc2fc01` | `15m` | 3,001 (951) | 557 (226) | -0.2307R | -0.0972R | 0.8335 | 0.7089 / 0.5647 | 99.74% | [-0.3693, -0.1840] | 0.00 | -0.2888R | `15m` cost drag (`-380R` delta at 30bps) |

All `12/12` variants failed Bonferroni multiple-testing significance (`alpha = 0.00417`) and `12/12` failed parameter sensitivity (`train+val` remained negative under `+10%` ATR perturbation).

---

## 2. Root-Cause Classification

1. **Excessive Transaction Costs on LTF (`15m`) & Tight Stops (Primary Cause for 3 `15m` + 2 `1h` variants):**
   - `15m` setups had tight stops (`0.25%–1.0%`), causing `20–30 bps` round-trip fee+spread+slippage+funding to consume `0.20R–0.45R` per trade. Raising costs from `20bps` to `30bps` dropped `KB-EMP-DAY1-15M` from `-565.3R` to `-945.4R`.
2. **Market-Regime Sensitivity — Chop Bleeding vs Trend Expansion (Primary Cause for `1h` Trend Setups):**
   - `KB-MS-BOS-RETEST-1H` (`OOS PF=1.6484`), `KB-OB-FVG-CHOCH-1H` (`OOS PF=1.2772`), and `KB-EMP-EMA-PULLBACK-1H` (`OOS PF=1.4659`) all performed well in the Nov 2026 OOS trend, but bled in the Aug–Oct 2026 `train+val` range/chop because `EMA20 > EMA50` alone does not distinguish trending expansion from sideways chop.
3. **Correlated Altcoin Beta & Cluster Inflation:**
   - Across 19 correlated perpetuals, `KB-MS-BOS-RETEST-1H` had `1,031` raw trades but only `354` 4h clusters (`N_eff=429`), and `867` trades were blocked under the `2`-same-direction correlated cap.
4. **Weak Structural/Noise Stop Buffers (`0.2–0.25*ATR`):**
   - Single-bar wick stops in `KB-CTB-SR-PIN-1H` and `KB-EMP-EMA-PULLBACK-1H` suffered premature stop-outs in normal 1h volatility.
5. **Sample Size & Implementation/Data Quality:**
   - **Not a cause:** Raw trade counts (`217–3,001`), OOS counts (`67–951`), and `1m` intrabar ambiguity (`0–5` bars total) were all healthy, and TS/Python parity passed `48/48`.
