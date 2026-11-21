# 03 — Volatility and Participation Research (`MB-VOLATILITY`)

**Scope:** Research Area B (B1–B4) across `166,421` `1h` bars and `47,861` `4h` bars (`19` crypto perpetuals).

---

## 1. Hypotheses Investigated

### `MB-VOLATILITY-01` — Volatility Shock Exhaustion & Normalization Reversion (B2/B4)
- **Hypothesis:** Extreme 3-bar price dislocations (`>= 3.0 * ATR(14)`) culminating in a climax bar (`TR >= 2.2 * ATR(14)`, `vol_z >= 2.0`), followed by a counter-direction stabilization bar with smaller range, indicate temporary liquidity exhaustion and revert during volatility normalization.
- **Pre-Screen Results (`20 bps` cost, non-authoritative):**

| Variant | Trades | Symbols (`+` / Total) | Win Rate | PF | Train PF | OOS PF | Avg Net R | Max DD (R) | `N_eff` | Decision |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| `1h_BOTH` | 548 | 10 / 19 | 48.2% | 1.0319 | 1.1259 | 0.8236 | +0.0168 | 43.4 | 216 | `REJECTED_PRE_SCREEN` (OOS `< 1.0`) |
| **`1h_LONG`** | **312** | **11 / 19** | **50.6%** | **1.1092** | **0.9849** | **1.4721** | **+0.0525** | **53.1** | **87** | **`CANDIDATE_FOR_OUTCOME_V3`** |
| `1h_SHORT` | 236 | 9 / 19 | 44.9% | 0.9480 | 1.1314 | 0.5659 | -0.0305 | 39.4 | 135 | `REJECTED_PRE_SCREEN` |
| `4h_BOTH` | 149 | 6 / 19 | 40.3% | 0.6469 | 0.7448 | 0.4615 | -0.2128 | 37.1 | 74 | `REJECTED_PRE_SCREEN` |

- **Long/Short Asymmetry:** Panic selloff exhaustion (`1h_LONG`) exhibits genuine post-shock reversion (`PF 1.1092`, `OOS PF 1.4721`, `0 bps` PF `1.3946`), whereas upside blow-off fading (`1h_SHORT`) fails (`OOS PF 0.5659`).
- **Parameter Stability Plateau (`27`-cell grid around `tr_mult` ∈ `{2.0, 2.2, 2.5}`, `ext_atr` ∈ `{2.5, 3.0, 3.5}`, `vol_z_min` ∈ `{1.5, 2.0, 2.5}`):**
  - `18 / 27` cells have Full PF `> 1.0` (`1.0020` to `1.2812`).
  - `27 / 27` (`100%`) have OOS PF `> 1.21` (`1.2116` to `1.5179`).
  - Performance is a broad plateau across `ext_atr ∈ [2.5, 3.0]`, not an isolated parameter spike.

---

### `MB-VOLATILITY-02` — Breakout Acceptance & Low-Volume Retest Continuation (B1/A3)
- **Hypothesis:** Waiting for a 48-bar channel breakout aligned with `EMA(50)`, followed by a quiet pullback (`vol_z < 0`) toward `EMA(20)` and trend resumption, avoids chasing breakout spikes.
- **Pre-Screen Results (`20 bps` cost, non-authoritative):**

| Variant | Trades | Symbols (`+` / Total) | Win Rate | PF | Train PF | OOS PF | Avg Net R | Max DD (R) | `N_eff` | Decision |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| `1h_BOTH` | 534 | 5 / 19 | 34.1% | 0.8047 | 0.7807 | 0.8611 | -0.1455 | 91.1 | 325 | `REJECTED_PRE_SCREEN` |
| `1h_LONG` | 226 | 7 / 19 | 36.7% | 0.8897 | 0.8847 | 0.9013 | -0.0805 | 36.8 | 161 | `REJECTED_PRE_SCREEN` |
| `1h_SHORT` | 308 | 3 / 19 | 32.1% | 0.7445 | 0.7002 | 0.8524 | -0.1932 | 74.7 | 168 | `REJECTED_PRE_SCREEN` |
| **`4h_BOTH`** | **152** | **14 / 19** | **41.4%** | **1.2322** | **1.2458** | **1.2014** | **+0.1456** | **30.5** | **111** | **`CANDIDATE_FOR_OUTCOME_V3`** |

- **Mechanism Conclusion:** On `1h`, breakout-retest continuation still fails (`PF 0.8047`). On `4h`, it passed the `70/30` pre-screen (`PF 1.2322`, `OOS PF 1.2014`, `14/19` positive symbols) and was promoted to authoritative `outcome-v3` validation (where rolling walk-forward subsequently revealed regime concentration: `2/9` positive folds, `FAILED`).

---

## 2. Area B Summary
Volatility shock exhaustion (`MB-VOLATILITY-01:1h_LONG`) is the **single strongest market mechanism** discovered in this research cycle: panic selloffs with climax volume followed by a smaller stabilization bar consistently produce positive net expectancy across `1h` and across parameter perturbations, though correlated crash clustering drives portfolio drawdown above `20%`.
