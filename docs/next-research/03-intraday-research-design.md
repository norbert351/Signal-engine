# Track A: Intraday Strategy Research Design (`15m` & `1h`)

**Track Scope:** Crypto perpetuals (`binance_usdm`, 19 enabled symbols, excluding `TONUSDT`)  
**Primary Timeframes:** `15m` and `1h` (with `4h` / `1h` HTF context)  
**Execution Posture:** Research-only (`tradingExecution = false`, `enabled = false`, `approved = false`).  
**Prior Baseline Failure Lessons Addressed:** All 5 root causes identified in `docs/post-phase4/01-strategy-failure-analysis.md`.

---

## 1. Track A Hypotheses & Structural Changes from `v1`/`v2`

| Failure Mode in `v1`/`v2` | Track A Redesign Control |
| :--- | :--- |
| **1. Cost drag on LTF (`15m`) & tight stops** | Mandatory minimum stop-distance floors: `>= 0.80%` (`15m`) and `>= 1.25%` (`1h`), plus minimum target `>= 2.0R–2.5R` so `20–30 bps` round-trip cost is `<= 0.25R` on `15m` and `<= 0.16R` on `1h`. |
| **2. Chop bleeding (`train+val <= 0`, `OOS > 0`)** | Explicit regime expansion gate: `ADX(14) >= 20` or `>= 22`, HTF (`4h` for `1h`, `1h` for `15m`) `EMA20 > EMA50` directional bias, and ATR expansion (`ATR(14) / SMA(ATR(14), 50) >= 1.05`) on trend-pullback/breakout setups. |
| **3. Correlated altcoin cluster inflation** | Portfolio simulator enforces `max 5` open positions, `max 2` same-direction correlated positions, BTC trend regime filter, and `4h` cluster-adjusted `N_eff` + block bootstrap. |
| **4. Premature noise stop-outs (`0.2–0.25*ATR`)** | Structural swing stops use `0.60*ATR(14)` buffers (or `1.50–1.75*ATR(14)` volatility stops) per `emperorbtc-stop-loss` + `CONFLICT-FIXED-PIP-VS-VOLATILITY-SL`. |
| **5. Unfiltered counter-trend & FX killzones** | No FX killzones applied to 24/7 crypto (`CONFLICT-SESSION-FILTER-FX-VS-CRYPTO`). No standalone reversal setups on `15m`/`1h`. |

---

## 2. Track A Candidate Roster (6 Variants)

1. **`NX-INTRA-1H-MS-REGIME-V1`** (`1h`, HTF `4h`)  
   - *Hypothesis:* Market Structure `BOS` + pullback retest only outperforms when gated by `4h` HTF alignment and `ADX(14) >= 22`, avoiding sideways chop while capturing `2.2R` trend legs.
   - *Citations:* `wade-fx-setups:p005`, `wade-fx-setups:p079`, `emperorbtc-stop-loss:p001`.
2. **`NX-INTRA-1H-OB-CHOCH-V1`** (`1h`, HTF `4h`)  
   - *Hypothesis:* Requiring `ChoCH` confirmation after Order Block + FVG mitigation (`CONFLICT-OB-DEFINITION-SMC-VS-WADE`) plus `ADX(14) >= 20` eliminates knife-catching fills in range-bound markets.
   - *Citations:* `smart-money-concepts:p018`, `smart-money-concepts:p042`, `emperorbtc-stop-loss:p001`.
3. **`NX-INTRA-1H-EMA-PULLBACK-V1`** (`1h`, HTF `4h`)  
   - *Hypothesis:* `EMA20/EMA50` pullbacks with `ATR` expansion (`>= 1.05x SMA50`) and `1.5*ATR` structural stops avoid the `0.25*ATR` wick-stop bleeding of `KB-EMP-EMA-PULLBACK-1H`.
   - *Citations:* `emperorbtc-manual:p142`, `candlestick-trading-bible:p010`, `emperorbtc-stop-loss:p001`.
4. **`NX-INTRA-1H-VWAP-SR-CROSS-V1`** (`1h`, HTF `4h`)  
   - *Hypothesis:* Moving EmperorBTC's Session VWAP + Daily Pivot S/R + StochRSI `%K/%D` cross (`CONFLICT-STOCH-RSI-OB-OS`) from `15m` to `1h` with `1.5*ATR` stops eliminates `15m` cost drag (`-380R` delta in `v1`).
   - *Citations:* `emperorbtc-manual:p146`, `emperorbtc-strategy-image:01`, `emperorbtc-stop-loss:p001`.
5. **`NX-INTRA-15M-SWEEP-BMS-V1`** (`15m`, HTF `1h`)  
   - *Hypothesis:* Liquidity sweep + `BMS` on `15m` can only survive `20–30 bps` costs when filtered by `1h ADX >= 22` and a `0.80%` minimum stop-distance floor with `2.5R` targets.
   - *Citations:* `wade-fx-setups:p046`, `wade-fx-setups:p079`, `emperorbtc-stop-loss:p001`.
6. **`NX-INTRA-15M-VOL-BREAKOUT-V1`** (`15m`, HTF `1h`)  
   - *Hypothesis:* Donchian(20) compression-to-expansion breakouts with `1.5x` volume surge, `1h` trend alignment, and a `0.85%` minimum stop floor capture fast impulse moves while staying flat during low-volume chop.
   - *Citations:* `wade-fx-setups:p005`, `emperorbtc-manual:p142`, `emperorbtc-stop-loss:p001`.

---

## 3. Track A Holding-Period, Cost & Validation Window Assumptions

- **Holding Period:** Maximum hold `24h` (`96` bars on `15m`) or `48h` (`48` bars on `1h`) time-stop to keep intraday exposure bounded.
- **Cost Model:** Evaluated at `cost-v2-20bps` (primary), `cost-v3-30bps` (stress), and `cost-v2-tiered` (`16–24 bps` by liquidity tier) + `0.01%` per 8h funding accrual on open positions.
- **Validation Windows (`24m` `15m` / `36m` `1h`):**
  - `15m` (24 months): Train `12m` / Validation `6m` / OOS `6m` (strictly chronological, zero overlap).
  - `1h` (36 months): Train `18m` / Validation `9m` / OOS `9m` (strictly chronological, zero overlap).
- **1m Intrabar Rule:** Where `1m` coverage exists, ambiguous same-bar SL+TP touches are resolved via `1m` sequence; where `1m` is unavailable in deep history, any same-bar SL+TP touch is classified `AMBIGUOUS` (conservatively counted as SL in stress checks).
