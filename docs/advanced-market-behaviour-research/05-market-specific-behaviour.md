# 05 — Market-Specific and Cross-Market Behaviour (`MB-CROSSMARKET`)

**Scope:** Research Area D across the `19` active Binance USD-M perpetual instruments (`TONUSDT` excluded/disabled).

---

## 1. Cross-Asset Correlation Structure
Across `166,421` `1h` bars (`2025-11-20` to `2026-11-20`), altcoin `1h` returns are strongly coupled to `BTCUSDT`:
- **Median Pearson correlation to `BTCUSDT`:** `0.733` (range `0.290` to `0.892`).
- **Implication:** Unfiltered multi-symbol signals are heavily dominated by market-wide BTC beta, reducing effective sample size (`N_eff` is typically `28%–55%` of raw trade count during macro events).

---

## 2. `MB-CROSSMARKET-01` — Idiosyncratic Altcoin Strength in Calm BTC Regime
- **Hypothesis:** Non-BTC instruments with `24h` excess return vs `BTCUSDT` (`z_100 >= 2.0`), `vol_z >= 1.0`, and `close > EMA(50)` while BTC is calm (`|btc_ret_24| < 2.0 * btc_atr_pct`) reflect genuine asset-specific demand.
- **Pre-Screen Results (`20 bps` cost, non-authoritative):**

| Variant | Trades | Symbols (`+` / Total) | Win Rate | PF | Train PF | OOS PF | Avg Net R | Max DD (R) | `N_eff` | Decision |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| `1h_LONG` | 440 | 8 / 18 | 34.8% | 0.8513 | 0.8268 | 0.9107 | -0.1068 | 55.3 | 267 | `REJECTED_PRE_SCREEN` |
| `4h_LONG` | 128 | 7 / 18 | 33.6% | 0.9154 | 1.0152 | 0.7171 | -0.0590 | 18.2 | 99 | `REJECTED_PRE_SCREEN` |

- **Cost Sensitivity (`1h_LONG`):** `0 bps` PF `1.0339`, `10 bps` PF `0.9370`, `20 bps` PF `0.8513`, `30 bps` PF `0.7749`.
- **Conclusion:** Idiosyncratic `24h` altcoin spikes during calm BTC regimes mean-revert rather than continue after `20 bps` costs.

---

## 3. Tier & Symbol Consistency of Surviving Candidates

### `MB-VOLATILITY-01:1h_LONG` (Volatility Shock Exhaustion)
- **Tier Breakdown (Pre-Screen):**
  - `MAJOR_BTC_ETH`: `43` trades, PF `1.0553`, Avg Net R `+0.0299`, WR `51.16%`
  - `LARGE_CAP_ALT`: `170` trades, PF `1.1695`, Avg Net R `+0.0774`, WR `53.53%`
  - `MID_HIGHVOL_ALT`: `99` trades, PF `1.0394`, Avg Net R `+0.0195`, WR `45.45%`
- **All 3 liquidity tiers are net profitable** (`PF > 1.0`), with `11/19` symbols positive and max single-symbol profit share `27.72%` (`outcome-v3`: `crossSymbolConsistent = true`). Edge is strongest in liquid large-cap alts (`AVAXUSDT` PF `2.16`, `SOLUSDT` PF `1.67`, `ADAUSDT` PF `1.84`, `ETHUSDT` PF `1.26`).

### `MB-VOLATILITY-02:4h_BOTH` (Breakout Retest Continuation)
- **Tier Breakdown (Pre-Screen):**
  - `MAJOR_BTC_ETH`: `15` trades, PF `1.1596`, Avg Net R `+0.1056`
  - `LARGE_CAP_ALT`: `67` trades, PF `0.9524`, Avg Net R `-0.0332`
  - `MID_HIGHVOL_ALT`: `70` trades, PF `1.5887`, Avg Net R `+0.3253`
- **Note:** Concentrated in `MID_HIGHVOL_ALT` (`SUIUSDT`, `DOGEUSDT`, `NEARUSDT`, `ARBUSDT`) and failed rolling walk-forward (`2/9` positive folds) in `outcome-v3`.
