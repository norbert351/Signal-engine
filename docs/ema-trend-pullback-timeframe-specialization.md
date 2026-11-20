# EMA Trend Pullback Timeframe Specialization (Stage 3)

**Date:** 2026-11-20  
**Dataset:** `full_crypto_19_dataset.json` (`81,719` candles)  
**Cost Model:** `cost-v2-20bps` (`outcome-v3`)

---

## 1. `1h` (`436` Trades) vs `4h` (`337` Trades) Independent Comparison

| Metric | `ema-trend-pullback` `1h` | `ema-trend-pullback` `4h` |
|---|---:|---:|
| Trades | `436` | `337` |
| Win Rate | `42.20%` | `32.94%` |
| Profit Factor (`20 bps`) | `1.1805` | `0.5361` |
| Avg Net R (`20 bps`) | `+0.1006R` | `-0.2911R` |
| Compounded Return | `+48.71%` | `-63.25%` |
| Max Drawdown | `36.10%` | `67.64%` |
| 95% Block Bootstrap CI | `[-0.0694, +0.2956]` | `[-0.4409, -0.1083]` |
| OOS PF (`20 bps`) | `2.2895` (`88` trades) | `0.8215` (`68` trades) |

**4h Verdict:** `4h` is statistically negative across Train (`PF 0.3915`), Validation (`PF 0.7256`), OOS (`PF 0.8215`), and both directions (`SHORT PF 0.5636`, `LONG PF 0.1834`), with `STRONG_DOWNTREND` at `PF 0.1768`. `4h` should be marked **DEGRADED** and deprioritized from further optimization.

---

## 2. `1h` Regime, Volatility, Direction & Session Breakdown (`436` Trades, `20 bps`)

- **Direction:** `SHORT` (`315` trades): `PF 1.5928`, `avgNetR +0.2906R`, `DD 21.37%`, CI `[+0.0368, +0.5383]`; `LONG` (`121` trades): `PF 0.4614`, `avgNetR -0.3941R`, `DD 39.99%`, CI `[-0.6507, -0.0266]`.
- **Volatility:** `LOW` (`152` trades): `PF 1.6771`, `DD 8.37%`, CI `[+0.0516, +0.6756]`; `NORMAL` (`215` trades): `PF 1.1062`, `DD 29.84%`; `HIGH` (`65` trades): `PF 0.5768`, `DD 21.27%`.
- **Trend State:** `TRANSITIONING` (`191`, `PF 1.4681`), `WEAK_DOWNTREND` (`60`, `PF 1.5046`), `STRONG_DOWNTREND` (`84`, `PF 1.4649`), `RANGING` (`48`, `PF 0.7530`), `STRONG_UPTREND` (`23`, `PF 0.4272`), `WEAK_UPTREND` (`30`, `PF 0.2583`).
- **Session:** `NY` (`110`, `PF 1.7756`), `LONDON` (`160`, `PF 1.0428`), `ASIA` (`166`, `PF 1.0402`).
- **Why `1h` still has `36.10%` DD:** Unfiltered `1h` includes `121` `LONG` counter-trend trades (`-38.47%` compounded) and `65` `HIGH`-volatility trades (`-17.48%` compounded). Even `SHORT`-only (`21.37%` DD) remains above the `20%` gate.
