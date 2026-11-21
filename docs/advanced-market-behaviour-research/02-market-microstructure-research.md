# 02 — Market Microstructure and Liquidity Research (`MB-LIQUIDITY`)

**Scope:** Research Area A (A1–A4) across `166,421` `1h` bars and `47,861` `4h` bars (`19` crypto perpetuals).  
**Data Limitation:** OHLCV bars cannot observe order-book depth, bid/ask queue changes, or hidden resting liquidity; high-volume small-body tests near structural extremes are classified strictly as **price-volume rejection**, not order-book absorption.

---

## 1. Hypotheses Investigated

### `MB-LIQUIDITY-01` — Failed Range Breakout / Acceptance-Rejection Reversal (A2/A3)
- **Hypothesis:** When price closes outside a causal 24-bar range (`rolling_swing_high(24)` / `rolling_swing_low(24)`) on bar `t-1` or `t-2` and closes back inside on bar `t` with `vol_z >= 0.5`, trapped breakout participants are forced to unwind.
- **Pre-Screen Results (`20 bps` cost, non-authoritative):**

| Variant | Trades | Symbols (`+` / Total) | Win Rate | PF | Train PF | OOS PF | Avg Net R | Max DD (R) | `N_eff` | Decision |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| `1h_BOTH` | 1,790 | 7 / 19 | 39.8% | 0.8553 | 0.8883 | 0.7789 | -0.0905 | 185.4 | 850 | `REJECTED_PRE_SCREEN` |
| `1h_LONG` | 828 | 5 / 19 | 37.9% | 0.8209 | 0.8697 | 0.7112 | -0.1125 | 113.9 | 362 | `REJECTED_PRE_SCREEN` |
| `1h_SHORT` | 1,054 | 8 / 19 | 41.6% | 0.9101 | 0.9243 | 0.8763 | -0.0556 | 102.0 | 556 | `REJECTED_PRE_SCREEN` |
| `4h_BOTH` | 539 | 10 / 19 | 41.4% | 1.0177 | 1.0973 | 0.8469 | +0.0105 | 59.9 | 306 | `REJECTED_PRE_SCREEN` |

- **Cost Sensitivity (`1h_BOTH`):** `0 bps` PF `1.0705`, `10 bps` PF `0.9556`, `20 bps` PF `0.8553`, `30 bps` PF `0.7671`.
- **Mechanism Conclusion:** Even before transaction costs (`0 bps`), failed 24-bar range breakouts on `1h` only yield PF `1.0705` (`1.1431` short, `1.0209` long). At realistic `20 bps` costs, the gross edge is completely consumed by fees/spread/slippage. On `4h`, OOS degrades to `0.8469`.

---

### `MB-LIQUIDITY-02` — Price-Volume Absorption & Structural Displacement (A1/A4)
- **Hypothesis:** At least `2` of the prior `4` bars testing within `0.35 * ATR(14)` of a 48-bar extreme with small bodies (`< 0.5 * ATR`) and elevated volume (`vol_z >= 0.5`), followed by a `>= 1.2 * ATR` displacement bar (`vol_z >= 0.75`).
- **Pre-Screen Results (`20 bps` cost, non-authoritative):**

| Variant | Trades | Symbols (`+` / Total) | Win Rate | PF | Train PF | OOS PF | Avg Net R | Max DD (R) | `N_eff` | Decision |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| `1h_BOTH` | 29 | 9 / 19 | 37.9% | 0.7761 | 0.5872 | 1.2683 | -0.1555 | 8.2 | 25 | `REJECTED_PRE_SCREEN` |
| `1h_LONG` | 14 | 4 / 11 | 28.6% | 0.6078 | 0.4330 | 1.0197 | -0.3102 | 6.3 | 12 | `REJECTED_PRE_SCREEN` |
| `1h_SHORT` | 15 | 6 / 13 | 46.7% | 0.9815 | 0.9137 | 1.0946 | -0.0112 | 4.9 | 13 | `REJECTED_PRE_SCREEN` |
| `4h_BOTH` | 1 | 0 / 1 | 0.0% | 0.0000 | 0.0000 | 0.0000 | -1.0335 | 1.0 | 1 | `REJECTED_PRE_SCREEN` |

- **Mechanism Conclusion:** Strict multi-bar price-volume rejection + displacement around 48-bar extremes is too rare (`29` trades in `166,421` `1h` bars) and shows negative expectancy (`-0.1555R` at `20 bps`, `0.9900` PF even at `0 bps`).

---

## 2. Area A Summary
Neither failed range breakouts (`MB-LIQUIDITY-01`) nor OHLCV price-volume absorption + displacement (`MB-LIQUIDITY-02`) survived pre-screening. Together with the prior milestone's rejection of `HYP-LIQUIDITY-SWEEP-REVERSAL` (PF `0.9125` in `outcome-v3`), OHLCV-only liquidity sweep/rejection setups around 24–48 bar swings do not overcome `20 bps` execution costs in crypto perpetuals.
