# Execution Cost Model Validation (Stage 6)

**Date:** 2026-11-20  
**Module:** [cost-model.ts](file:///home/deploy/Signal-engine/packages/core/src/cost-model.ts)  
**Dataset:** `full_crypto_19_dataset.json` (`81,719` candles, `19` crypto symbols)

---

## 1. Versioned Cost Models

| Version | Fee/Side (bps) | Spread (bps) | Slippage/Side (bps) | Funding/8h (bps) | Gap Extra Slippage (bps) | Liquidity Tiering |
|---|---:|---:|---:|---:|---:|---|
| `cost-v0-zero` | `0.0` | `0.0` | `0.0` | `0.0` | `0.0` | No |
| `cost-v1-10bps` | `3.5` | `1.0` | `1.0` | `0.0` | `0.0` | No |
| `cost-v2-20bps` | `5.0` | `4.0` | `3.0` | `1.0` | `2.0` | No |
| `cost-v3-30bps` | `7.5` | `5.0` | `5.0` | `1.5` | `5.0` | No |
| `cost-v4-50bps` | `10.0` | `10.0` | `10.0` | `2.0` | `10.0` | No |
| `cost-v2-tiered` | `5.0` | `4.0` | `3.0` | `1.0` | `3.0` | Yes (`1.0x` / `1.25x` / `1.5x`) |

*Limitation:* Instrument-specific historical bid-ask orderbook spread and tick-level slippage are not in the OHLCV dataset; therefore `cost-v2-tiered` uses deterministic tier multipliers (`TIER_1` BTC/ETH `1.0x`, `TIER_2` majors `1.25x`, `TIER_3` alts `1.5x`) alongside flat `10/20/30/50 bps` sensitivity scenarios.

---

## 2. Six-Strategy Cost Sensitivity Matrix

| Strategy | Trades | PF (`0 bps`) | PF (`10 bps`) | PF (`20 bps`) | PF (`30 bps`) | PF (`50 bps`) | PF (`tiered`) | Avg Net R (`20 bps`) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| `ema-trend-pullback` | `773` | `0.9790` | `0.9163` | `0.8806` | `0.8360` | `0.7452` | `0.8616` | `-0.0702R` |
| `range-breakout-retest` | `89` | `1.1267` | `1.0635` | `1.0089` | `0.9560` | `0.8591` | `0.9884` | `+0.0061R` |
| `market-structure-continuation` | `652` | `0.8827` | `0.8266` | `0.7937` | `0.7533` | `0.6714` | `0.7762` | `-0.1229R` |
| `support-resistance-rejection` | `688` | `0.6354` | `0.5933` | `0.5615` | `0.5287` | `0.4670` | `0.5470` | `-0.3313R` |
| `trend-reversal-momentum` | `533` | `0.8522` | `0.8010` | `0.7454` | `0.6982` | `0.6174` | `0.7309` | `-0.1624R` |
| `volatility-expansion-breakout` | `30` | `1.3881` | `1.3154` | `1.2571` | `1.1965` | `1.0803` | `1.2400` | `+0.1396R` |

**Key Finding:** Even at `0 bps` (`cost-v0-zero`), `ema-trend-pullback` (`PF 0.9790`), `market-structure-continuation` (`PF 0.8827`), `support-resistance-rejection` (`PF 0.6354`), and `trend-reversal-momentum` (`PF 0.8522`) are below `PF 1.0`. Transaction costs amplify losses (`-0.06R` to `-0.10R` per trade at `20–30 bps`), but they are **not** the primary cause of negative expectancy in those four strategies. `range-breakout-retest` breaks even around `20 bps` (`PF 1.0089`) and turns negative at `30 bps` (`PF 0.9560`).
