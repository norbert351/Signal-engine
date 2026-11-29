# Audit 12: `NX-SWING-1D-DONCHIAN-TREND-V1` — Gate Audit & Evidence Reconciliation

**Audit Date (UTC):** 2026-11-30  
**Strategy ID:** `NX-SWING-1D-DONCHIAN-TREND-V1` (`v1.0.0`, Track B Swing, `1d`)  
**Frozen Config Hash:** `6c454019d7daddf2` (`frozenAt = 2026-11-29T21:58:24.449472+00:00`)  
**Maturity State (`qualification-engine.ts`):** **`INCONCLUSIVE`** (`13/14` qualification gates passed; **`1` gate failed**: `bonferroniSignificant`). Strategy remains **`DISABLED`**.

---

## 1. Evidence Sources Reconciled

- [11-track-b-swing-evaluation.md](file:///home/deploy/Signal-engine/docs/next-research/11-track-b-swing-evaluation.md)
- [track_b_swing_results.json](file:///home/deploy/Signal-engine/research/crypto_next_generation/track_b_swing_results.json)
- [strategy_specs.json](file:///home/deploy/Signal-engine/research/crypto_next_generation/strategy_specs.json)
- [run_nextgen_backtests.py](file:///home/deploy/Signal-engine/scripts/run_nextgen_backtests.py)
- [qualification-engine.ts](file:///home/deploy/Signal-engine/packages/core/src/qualification-engine.ts)
- Direct recomputation against `signal_engine_staging.market_candles` (`19` symbols × `1,095` daily bars).

All summary figures in `11-track-b-swing-evaluation.md` match `track_b_swing_results.json` and direct database recomputation exactly.

---

## 2. Chronological Splits, Trade Counts & Gross/Net Performance

**Dataset:** `1,095` complete `1d` bars per symbol (`2023-11-30` .. `2026-11-28` UTC) across `19` enabled `binance_usdm` perpetuals (`TONUSDT` excluded).  
**Portfolio Exposure Caps:** `maxOpenPositions = 5`, `maxSameDirectionCorrelated = 2`, `1%` risk per trade.  
**Raw Uncapped Trades:** `403` -> **Portfolio-Capped Trades:** `108` (`clusters = 97`, `nEff = 107.2`, `ambiguousTrades = 0`).

| Window / Cost Tier | Date Range (UTC) | Bars/Sym | Capped Trades | Expectancy (`R`) | Profit Factor | Max Drawdown |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Overall — Gross (0 bps, 0 funding)** | `2023-11-30 .. 2026-11-28` | `1,095` | `108` | `+0.3578R` | `1.6303` | `7.74%` |
| **Overall — Primary (`20 bps` + `1 bps/8h`)** | `2023-11-30 .. 2026-11-28` | `1,095` | `108` | **`+0.2828R`** | **`1.4694`** | **`9.03%`** |
| **Overall — Stress (`30 bps` + `1 bps/8h`)** | `2023-11-30 .. 2026-11-28` | `1,095` | `108` | **`+0.2724R`** | **`1.4477`** | **`9.21%`** |
| **Train (`50%`) — Primary (`20 bps`)** | `2023-11-30 .. 2025-05-29` | `547` | `49` | `+0.1308R` (gross `+0.2033R`) | `1.2017` (gross `1.3315`) | — |
| **Validation (`25%`) — Primary (`20 bps`)** | `2025-05-30 .. 2026-02-27` | `274` | `26` | `+0.2632R` (gross `+0.3379R`) | `1.4452` (gross `1.6167`) | — |
| **Train + Val Combined (`20 bps`)** | `2023-11-30 .. 2026-02-27` | `821` | `75` | **`+0.1767R`** | — | — |
| **OOS (`25%`) — Primary (`20 bps`)** | `2026-02-28 .. 2026-11-28` | `274` | `33` | **`+0.5238R`** (gross `+0.6027R`) | **`1.9648`** (gross `2.1699`) | — |

---

## 3. Statistical Validation, Sensitivity, Regime & Symbol Concentration

- **4h-Cluster Dependence & Bootstrap CI (`20 bps`):**
  - `clusters = 97`, `nEff = 107.2`
  - Block-bootstrap 95% CI: **`[+0.0041R, +0.6449R]`** (`clusterCi95Lower = +0.0041R > 0`, **PASS**).
- **Multiple-Testing Correction (EXACT FAILED GATE):**
  - Two-sided normal z-test on cluster means: **`pValue = 0.06002`**.
  - Bonferroni threshold across `N = 12` pre-registered variants: **`alpha = 0.05 / 12 = 0.004167`**.
  - Because `0.06002 > 0.004167`, **`bonferroniSignificant = false`** (`multipleTestingNotSignificant` in `qualification-engine.ts`).
  - *Root cause of failure:* `97` daily clusters over 3 years lacks statistical power to clear `p < 0.004167` despite strong net expectancy (`+0.2828R`).
- **Walk-Forward Stability:** `3/4` chronological folds positive (**`0.75`** >= `0.50`).
- **Parameter Sensitivity (`+/- 10%` SL multiplier at `20 bps`):**
  - `0.9x` SL (`-10%`): `128` trades, `+0.1211R`, `PF = 1.1826`
  - `1.0x` SL (baseline): `108` trades, `+0.2828R`, `PF = 1.4694`
  - `1.1x` SL (`+10%`): `96` trades, `+0.3228R`, `PF = 1.6121`
  - Smooth positive plateau across `0.9x–1.1x` (**PASS**).
- **BTC Regime Stability (`20 bps`):**
  - `TREND_UP` (`50` trades): `+0.1521R`, `PF = 1.233`
  - `RANGE` (`28` trades): `+0.4653R`, `PF = 1.810`
  - `TREND_DOWN` (`30` trades): `+0.3301R`, `PF = 1.607`
- **Cross-Symbol Consistency & Concentration Risk:**
  - `11/19` (`57.9%`) symbols net positive (`crossSymbolConsistent = true`).
  - **Concentration Risk Note:** Total capped net R is `+30.54R`; `TRXUSDT` alone contributed `+11.59R` (`13` trades, `37.9%` of total net R), followed by `UNIUSDT` (`+6.81R`), `ARBUSDT` (`+5.87R`), and `NEARUSDT` (`+5.72R`), whereas `BTCUSDT` (`3` trades, `-0.99R`) and `SOLUSDT` (`6` trades, `-2.27R`) were negative under portfolio caps.

---

## 4. Assessment of Extending `1d` History to 4–5 Years (Exploratory Only)

Verified Binance USD-M `onboardDate` (`fapi.binance.com/fapi/v1/exchangeInfo`) for the 19 symbols:
- **15 symbols** (`BTCUSDT` 2019-09-08 through `NEARUSDT` 2020-10-15) have full 4–5 year history (`>= 2021-11-30`).
- **4 symbols** listed later: `OPUSDT` (`2022-06-01`), `APTUSDT` (`2022-10-18`), `ARBUSDT` (`2023-03-23`), `SUIUSDT` (`2023-05-03`).

**Research Assessment:**
1. **Unbalanced Panel & Missing Candles:** Extending back to `2021-11-30` creates a 15-symbol panel in 2021–2022 transitioning to 19 symbols by May 2023.
2. **Survivorship & Post-Listing Selection Bias:** The 19-symbol universe consists of survivors active in late 2026; delisted/collapsed 2021–2023 perpetuals are absent, which can bias long-horizon trend results upward.
3. **Regime Shift:** `2021-11 .. 2023-11` includes the 2022 crypto bear market and 2023 compression, offering useful out-of-sample stress testing if pre-registered, **but** any post-hoc 4–5 year rerun on the already-observed winner must be labelled **exploratory only** (not confirmatory) unless a fresh confirmatory protocol is pre-registered before execution.
