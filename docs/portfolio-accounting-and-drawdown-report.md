# Portfolio Accounting & Drawdown Report (Stage 3)

**Date:** 2026-11-20  
**Module:** [portfolio-accounting.ts](file:///home/deploy/Signal-engine/packages/core/src/portfolio-accounting.ts)  
**Dataset:** `full_crypto_19_dataset.json` (`81,719` candles, `19` symbols, SHA-256 `bb96721fc06e6b51cd21da3c08ecaffd69cf6edac9b742efb1a6341b65719d45`)  
**Cost Model:** `cost-v2-20bps` (`1%` hypothetical risk per trade on `$10,000` initial capital)  
**Safety:** `actualUserAccountExposureKnown=false`

---

## 1. Chronological Equity & Concept Separation

`simulateChronologicalPortfolio()` strictly separates:
1. Un-sized price returns (`unsized.avgGrossReturnPct`, `unsized.avgNetReturnPct`).
2. Individual hypothetical trade R (`individualTradeR.avgNetR`, `medianNetR`, `profitFactor`).
3. Position-sized hypothetical PnL (`sizedPortfolio.compoundedReturnPct`).
4. Combined chronological portfolio equity (`equityCurve` ordered by exit timestamp, `drawdownEvents`).
5. Actual user account exposure (`actualUserAccountExposureKnown: false`).

---

## 2. Position Concurrency Scenarios (`ema-trend-pullback`, `20 bps`)

| Scenario | Eligible | Accepted | Rejected | PF | Avg Net R | Comp Return | Max DD | Max Concurrency | Opportunity Loss R | OOS Accepted | OOS PF |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `unlimited` | `773` | `773` | `0` | `0.8806` | `-0.0702` | `-45.35%` | `75.41%` | `42` | `0.0000` | `155` | `1.8347` |
| `onePerSymbol` | `773` | `575` | `198` | `1.0004` | `+0.0002` | `-4.59%` | `56.52%` | `19` | `-54.3881` | `155` | `1.8347` |
| `cap10_onePerSym` | `773` | `465` | `308` | `0.9502` | `-0.0285` | `-15.67%` | `54.49%` | `10` | `-41.0172` | `107` | `1.6970` |
| `cap7_onePerSym` | `773` | `377` | `396` | `0.8413` | `-0.0958` | `-32.42%` | `54.68%` | `7` | `-18.1259` | `82` | `1.7219` |
| `cap5_onePerSym` | `773` | `293` | `480` | `0.8163` | `-0.1143` | `-30.17%` | `47.52%` | `5` | `-20.7613` | `62` | `1.7447` |
| `cap3_onePerSym` | `773` | `192` | `581` | `0.7591` | `-0.1578` | `-27.33%` | `36.97%` | `3` | `-23.9428` | `36` | `1.4847` |
| `cap2_onePerSym` | `773` | `142` | `631` | `0.6715` | `-0.2226` | `-27.94%` | `29.74%` | `2` | `-22.6353` | `26` | `0.8358` |
| `cap1_onePerSym` | `773` | `78` | `695` | `0.5437` | `-0.3307` | `-23.20%` | `24.07%` | `1` | `-28.4562` | `15` | `0.7393` |

**Key Finding:** Enforcing `onePerSymbol` eliminates `198` overlapping same-symbol signals (`opportunityLossR = -54.39R`), raising PF from `0.8806` to `1.0004` and cutting Max DD from `75.41%` to `56.52%`. Tighter concurrency caps (`cap7`..`cap1`) reduce Max DD further (`24.07%` at `cap1`) but **degrade PF** (`0.5437` at `cap1`) because first-come admission fills slots with correlated losers and misses subsequent recoveries.

---

## 3. Position Concurrency Scenarios (`range-breakout-retest`, `20 bps`)

| Scenario | Eligible | Accepted | Rejected | PF | Avg Net R | Comp Return | Max DD | Max Concurrency | Opportunity Loss R | OOS Accepted | OOS PF |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `unlimited` | `89` | `89` | `0` | `1.0089` | `+0.0061` | `-0.48%` | `26.29%` | `12` | `0.0000` | `19` | `3.3751` |
| `onePerSymbol` | `89` | `86` | `3` | `1.0044` | `+0.0031` | `-0.72%` | `26.29%` | `12` | `+0.2813` | `19` | `3.3751` |
| `cap10_onePerSym` | `89` | `84` | `5` | `1.0431` | `+0.0293` | `+1.50%` | `26.29%` | `10` | `-1.9176` | `17` | `4.7415` |
| `cap5_onePerSym` | `89` | `77` | `12` | `0.9404` | `-0.0417` | `-3.99%` | `26.29%` | `5` | `+3.7591` | `10` | `7.4898` |
| `cap1_onePerSym` | `89` | `36` | `53` | `0.9128` | `-0.0624` | `-2.61%` | `16.46%` | `1` | `+2.7921` | `3` | `4.6181` |
