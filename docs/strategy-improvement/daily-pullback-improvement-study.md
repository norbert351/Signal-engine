# Daily Pullback Improvement Study (`SQ-SWING-4H-DAILY-PULLBACK-V1`)

**Date (UTC):** `2026-12-04`
**Parent Strategy:** `SQ-SWING-4H-DAILY-PULLBACK-V1` (`08d640e0e5f9a97d`, `RESEARCH_RETAINED`)

---

## 1. Trade-Level & Drawdown Decomposition (Baseline: 487 Capped / 125 OOS)

- **Expectancy & PF:** `gross = +0.1847R`, `net20 = +0.1101R` (`PF = 1.1669`), `net30 = +0.0871R` (`PF = 1.1293`), `OOS20 = +0.1109R` (`oosPF = 1.1700`).
- **Drawdown & Streaks:** `dd20 = 18.44%`, `dd30 = 20.51%` (exceeds `20%` gate at 30 bps), `worst10TradeSeqR = -10.4714R`, `worst20TradeSeqR = -14.3179R`, `maxLosingStreak = 12`, `avgMaeR = 0.9593`, `avgMfeR = 1.5070`.
- **Asymmetry & Regimes:** `LONG` (`237`): `+0.0535R` vs `SHORT` (`250`): `+0.1637R`. `TREND_UP` (`215`): `+0.1738R`, `RANGE` (`60`): `+0.2105R`, `TREND_DOWN` (`212`): `+0.0170R`.
- **Stability:** `13/19` symbols positive (`BTCUSDT` = `26.56%`, `LOSO = +0.0852R`), `WF = 1.0`, positive in `2024/2025/2026`, `bestTradeSharePct = 4.62%`.
- **Significance:** `clusterCi95 = [+0.0298, +0.3419]`, `p_unadj = 0.027121`, `bonfP (m=5) = 0.135605 > 0.05`.

---

## 2. Controlled Improvement Variants Tested (`m = 5` Family)

| Variant ID | Hash | Hypothesis | Cap / OOS | Exp20 / OOS PF | DD20 / DD30 | Cluster CI95 | Bonf. p | Outcome |
|---|---|---|---:|---|---|---|---|---|
| `IMP-SWING-4H-PULLBACK-V1` | `bc25dcbc9752aeab` | Add `4h ADX>=20` + `EMA20/50` align | `358 / 84` | `-0.0043R` / `1.063` | `23.09%` / `24.96%` | `[-0.1121, +0.2140]` | `1.0` | **REJECT** (late entries degraded edge) |
| `IMP-SWING-4H-PULLBACK-V2` | `134a2a5693a79af0` | Raise `htfAdxMin` `20 -> 25` | `414 / 106` | `+0.0660R` / `0.980` | `18.25%` / `19.79%` | `[-0.0462, +0.2648]` | `1.0` | **REJECT** (`oosPF < 1.0`, `TRXUSDT=47.91%`) |
| `IMP-SWING-4H-PULLBACK-V3` | `886b6005622da607` | Widen stop `2.0 -> 2.25 ATR` | `418 / 105` | `+0.0967R` / `1.170` | `16.82%` / `17.78%` | `[-0.0029, +0.2913]` | `0.2713` | **INCONCLUSIVE** (improved DD30 `< 18%`, CI barely crosses 0) |
| `IMP-SWING-4H-PULLBACK-V4` | `4488476d6575ff1d` | `SHORT`-only asymmetric variant | `250 / 66` | `+0.1637R` / `1.199` | `18.69%` / `20.03%` | `[+0.0342, +0.4497]` | `0.1194` | **RETAIN FOR RESEARCH** (`p_unadj=0.0239`, still fails Bonferroni) |

---

## 3. Conclusion

None of the 4 controlled variants passed `bonferroniSignificant` (`m = 5`). Requiring 4h EMA alignment (`V1`) or higher daily ADX (`V2`) hurt OOS performance. `V3` (`2.25 ATR` stop) reduced 30 bps drawdown to `17.78%`, while `V4` (`SHORT`-only) raised expectancy to `+0.1637R`. Both `SQ-SWING-4H-DAILY-PULLBACK-V1` and `V4` require prospective shadow evidence rather than parameter tuning.
