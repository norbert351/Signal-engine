# Directional, Entry/Exit & Controlled Ablation Diagnostics (Stages 3–6)

**Date:** 2026-11-20

## 1. Directional Performance (`market-structure-continuation`)
- `LONG`: `1,385` trades, `PF 0.4327`
- `SHORT`: `4,440` trades, `PF 1.6819`
- **Diagnosis:** Strong regime interaction—the sampled `Nov 2026` crypto window is predominantly bearish (`SHORT` continuation impulses captured `4,440` stacked entries). Even `SHORT` signals fail once non-overlapping portfolio caps are applied (`PF < 1.0` across all `cap1..cap10` and `onePerSymbol` portfolios).

## 2. Entry & Exit Diagnostics (`barsSinceBreak 0..6`)
- `bar_0` (`1,562t`, `PF 1.1908`, `DD 94.08%`) through `bar_6` (`535t`, `PF 1.3705`, `DD 39.97%`) all exhibit high concurrency (`maxConcurrency 26–99`) because every bar in the `0..6` window re-enters the same BOS impulse.

## 3. Controlled Intelligence Ablation on Non-Overlapping `market-structure-continuation` (`dedupeBosAndOnePerSymbol`, `770t`)
| Variant | Trades | PF | Avg Net R | Max DD | OOS PF |
|---|---:|---:|---:|---:|---:|
| `A_msc_baseline` | `770` | `0.9054` | `-0.0589R` | `76.28%` | `1.4442` |
| `B_msc_regime` | `572` | `0.8859` | `-0.0699R` | `67.44%` | `1.3637` |
| `C_msc_mtf` | `572` | `0.9276` | `-0.0438R` | `66.67%` | `1.4855` |
| `D_msc_struct` | `770` | `0.9054` | `-0.0589R` | `76.28%` | `1.4442` |
| `E_msc_vol` | `726` | `0.8954` | `-0.0653R` | `74.86%` | `1.3889` |
| `F_msc_xmk` | `742` | `0.9482` | `-0.0317R` | `71.50%` | `1.4912` |
| `G_msc_combined` | `552` | `0.9314` | `-0.0413R` | `63.41%` | `1.4867` |
| `H_msc_combined_cap3` | `212` | `0.7247` | `-0.1805R` | `45.87%` | `1.2551` |

**Conclusion:** Intelligence filtering does **not** rescue `market-structure-continuation` once same-symbol overlapping/duplicate trades are removed (`all PF < 1.0`).

## 4. Hypothesis Preregistration (`HYP-MSC-V2-DEDUPE`)
- **Preregistered Hypothesis:** Deduplicating BOS entries (`1` per BOS, `1` open per symbol) + `btcRegime` cross-market alignment (`F_msc_xmk`) + `cap3` concurrency would reduce drawdown below `20%` while preserving `PF >= 1.15`.
- **Falsification Result:** **FALSIFIED** (`dedupeBosOnePerSymCap3` `PF 0.9623`, `DD 31.60%`; `H_msc_combined_cap3` `PF 0.7247`, `DD 45.87%`). Variant remains unpromoted and disabled.
