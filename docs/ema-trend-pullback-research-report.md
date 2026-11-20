# Controlled EMA Trend Pullback Research Report (Stage 9)

**Date:** 2026-11-20  
**Strategy:** `ema-trend-pullback` (`v1`, `773` canonical signals, `155` OOS signals)  
**Cost Model:** `cost-v2-20bps` (`outcome-v3`)

---

## 1. Preregistered Independent Hypothesis Tests (`20 bps`)

| Hypothesis | Description | Retained | Retention % | PF | Avg Net R | Max DD | OOS Trades | OOS PF |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| `H-EMA-BASE` | Unfiltered baseline | `773` | `100.00%` | `0.8806` | `-0.0702R` | `75.41%` | `155` | `1.8347` |
| `H-EMA-A` | `ADX >= 20` on entry TF | `0` | `0.00%` | `—` | `—` | `—` | `0` | `—` |
| `H-EMA-B` | Entry structure `trend === htfTrend` | `212` | `27.43%` | `0.7358` | `-0.1673R` | `36.94%` | `43` | `0.8815` |
| `H-EMA-C` | `0.4% <= ATR% <= 3.5%` | `772` | `99.87%` | `0.8794` | `-0.0710R` | `75.41%` | `155` | `1.8047` |
| `H-EMA-D` | Shallow pullback (`close` inside `ema50`) | `742` | `95.99%` | `0.8653` | `-0.0797R` | `75.20%` | `149` | `1.8397` |
| `H-EMA-E1` | `SHORT` direction only | `634` | `82.02%` | `1.0169` | `+0.0093R` | `67.64%` | `127` | `2.2550` |
| `H-EMA-E2` | `LONG` direction only | `139` | `17.98%` | `0.4205` | `-0.4328R` | `47.08%` | `28` | `0.2983` |
| `H-EMA-G1` | `1h` timeframe only | `436` | `56.40%` | `1.1805` | `+0.1006R` | `36.10%` | `88` | `2.2895` |
| `H-EMA-G2` | `4h` timeframe only | `337` | `43.60%` | `0.5361` | `-0.2911R` | `67.64%` | `68` | `0.8215` |

---

## 2. Key Findings

1. **Why Previous Milestone Showed `PF 1.1585`:** The previous `10 bps` figure included the `shadow-tracker.ts` partial-exit `realizedR` bug (`tp1FillPrice` used instead of blended return) and a fixed `2%` stop approximation. Under `outcome-v3`, unfiltered `ema-trend-pullback` is `PF 0.9163` at `10 bps` and `PF 0.8806` at `20 bps`.
2. **Primary Performance Split (`1h` vs `4h`):** `1h` (`436` trades) achieves `PF 1.1805`, `avgNetR +0.1006R`, `OOS PF 2.2895`, whereas `4h` (`337` trades) collapses to `PF 0.5361`, `avgNetR -0.2911R`.
3. **Drawdown Gate Still Fails:** Even `1h`-only (`H-EMA-G1`) has `Max DD = 36.10%` (`> 20%` promotion gate), so no variant qualifies.
