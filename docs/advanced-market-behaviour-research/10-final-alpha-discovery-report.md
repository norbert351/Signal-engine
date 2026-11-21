# 10 — Final Alpha Discovery Report

**Date:** 2026-11-21  
**Branch:** `research/advanced-market-behaviour-alpha` (from `feat/integrated-research-baseline` @ `92e4094`)  
**Dataset:** `extended_crypto_19_dataset_v2.json` (`304,304` candles, `19` symbols × `4` timeframes, SHA-256 `b1aaea032388c82baafb9759247f5e42e878f4be77cbdcbd0b6f1127931459c6`)  
**Safety Status:** `tradingExecution=false`, `0/6` original strategies enabled/approved, `37` shadow evaluations preserved, `0` Twelve Data credits consumed.

---

## Executive Summary & Answers to Required Research Questions

1. **Which market mechanisms showed the strongest evidence?**  
   **Volatility Shock Exhaustion & Normalization Reversion (`MB-VOLATILITY-01:1h_LONG`)** — fading extreme 3-bar downside dislocations (`>= 3.0 * ATR(14)`) with climax volume (`vol_z >= 2.0`, `TR >= 2.2 * ATR`) after a smaller counter-direction stabilization bar. In authoritative `outcome-v3` (`cost-v2-20bps`), it achieved **Full PF `1.1790`**, **OOS PF `1.6581`**, **`5/7` (`71.43%`) positive walk-forward folds**, **`11/19` positive symbols**, and remained profitable across `10–30 bps` cost models and across **`18/27`** parameter-grid cells (`27/27` OOS PF `> 1.21`).

2. **Which hypotheses were rejected early?**  
   - `MB-LIQUIDITY-01` (Failed Range Breakout): `1h_BOTH` PF `0.8553`, `4h_BOTH` OOS PF `0.8469` — gross edge consumed by `20 bps` costs.
   - `MB-LIQUIDITY-02` (Price-Volume Rejection + Displacement): `29` trades on `1h`, PF `0.7761` — too rare and negative expectancy.
   - `MB-DERIVATIVES-01` (Relative Negative Funding Extreme + EMA20 Reclaim): `1h_LONG` PF `0.5046` (`24.8%` WR, `1/16` positive symbols) — negative funding persists during downtrends; brief reclaims are bull traps.
   - `MB-CROSSMARKET-01` (Idiosyncratic Altcoin Strength in Calm BTC Regime): `1h_LONG` PF `0.8513` — `24h` alt spikes mean-revert after costs.
   - `MB-DERIVATIVES-02` (Open Interest) & `MB-DERIVATIVES-03` (Liquidations): **`INSUFFICIENT_DATA`** (Binance retains only `31` days of OI/ratios; `/fapi/v1/allForceOrders` returns `404`).

3. **Which hypotheses reached authoritative validation?**  
   Two candidates survived pre-screening and entered `outcome-v3`: `MB-VOLATILITY-01:1h_LONG` and `MB-VOLATILITY-02:4h_BOTH`.

4. **Did any candidate pass qualification?**  
   **No (`0` candidates reached `QUALIFIED_FOR_REVIEW`).**  
   - `MB-VOLATILITY-01:1h_LONG` achieved **`RESEARCH_CANDIDATE`** (passed 8/9 gates; failed only `maxDrawdownPct`: `27.58% > 20%`, and Bonferroni cluster-bootstrap significance `statisticallySignificantAfterMultipleTesting = false` due to `N_eff = 87`).  
   - `MB-VOLATILITY-02:4h_BOTH` **`FAILED`** (`oosPf 1.1146 < 1.15`, `maxDrawdownPct 26.22% > 20%`, `walkForwardPositiveRatio 0.22 < 0.50`).

5. **Which market conditions produced the strongest repeatable opportunities?**  
   Acute `1h` downside volatility shocks (`TR >= 2.2 * ATR`, `vol_z >= 2.0`) followed by immediate range-contraction stabilization, particularly in liquid large-cap altcoins (`AVAXUSDT`, `SOLUSDT`, `ADAUSDT`, `ETHUSDT`).

6. **Did any candidate depend excessively on one symbol or one market period?**  
   - `MB-VOLATILITY-01:1h_LONG` did **not** depend on one symbol (`11/19` positive, max single-symbol share `27.72%`, all `3` liquidity tiers PF `> 1.0`) and was positive in `5/7` rolling walk-forward folds.  
   - `MB-VOLATILITY-02:4h_BOTH` depended heavily on `MID_HIGHVOL_ALT` and `2/9` trending walk-forward folds.

7. **Which findings are statistically credible?**  
   The directional asymmetry of `MB-VOLATILITY-01` (`1h_LONG` OOS PF `1.6581` vs `1h_SHORT` OOS PF `0.5659`) and its `27/27` OOS parameter-plateau stability are credible structural findings, though `N_eff = 87` leaves the cluster-bootstrap 95% CI `[-0.1134R, +0.3591R]` spanning zero under conservative Bonferroni correction ($\alpha = 0.008333$).

8. **Which candidate deserves forward shadow observation?**  
   **`MB-VOLATILITY-01:1h_LONG`** — as a **`RESEARCH_CANDIDATE`** only (read-only shadow tracking, disabled for live execution, `autoApproveAllowed = false`), to accumulate independent out-of-sample clusters and verify whether cluster-aware concurrency capping brings drawdown below `20%`.

9. **Which research directions should we stop pursuing?**  
   - OHLCV-only 24–48 bar liquidity sweep / failed-breakout reversals on `1h` (`3` independent formulations all failed at `0.85–0.91` PF).
   - Negative funding + `EMA(20)` reclaim longs (`PF 0.5046`).
   - `24h` idiosyncratic altcoin momentum chasing in calm BTC regimes (`PF 0.8513`).

10. **What is the single most promising next research direction?**  
    **Cluster-aware portfolio risk control & forward shadow observation on `MB-VOLATILITY-01:1h_LONG`** — specifically testing whether capping simultaneous panic-reversion exposure (`maxConcurrentPositions <= 2` or cluster-normalized sizing) reduces `27.58%` drawdown below `20%` on `extended-crypto-19-v2` and subsequent live shadow data without overfitting entry parameters.
