# Signal Engine — Independent Statistical & Robustness Validation Report

**Date (UTC):** `2026-12-02`
**Authoritative Gate Implementation:** `evaluateQualificationMaturity` (`packages/core/src/qualification-engine.ts`) & `FROZEN_STRATEGY_ELIGIBILITY_REGISTRY` (`packages/core/src/strategy-selection-engine.ts`)

---

## 1. Preserved Authoritative Statistical Promotion Gates

Verified unchanged in `packages/core/src/qualification-engine.ts`:
- `dataQualityValid === true`, `implementationValid === true`, `noLookahead === true`, `noDuplicateEventInflation === true`
- `totalTrades >= 100`, `oosTrades >= 30`, `effectiveSampleSize >= 30`
- `overallPf >= 1.0`, `oosPf >= 1.15`, `oosNetExpectancy > 0`
- `maxDrawdownPct <= 20%`, `walkForwardPositiveRatio >= 0.50`, `crossSymbolConsistent === true`
- `clusterCi95Lower > 0`, `statisticallySignificantAfterMultipleTesting === true`, `parameterStable !== false`
- `autoApproveAllowed: false` (hardcoded)

---

## 2. Independent Robustness Results (`snap-46d5ca6a3d242516` / Live Staging `market_candles`)

### 2.1 `SQ-SWING-4H-DAILY-PULLBACK-V1` (`08d640e0e5f9a97d`, `4h`)

- **Prefix Invariance (70% `BTCUSDT` truncation):** **PASS** (`65/65` trades exact match on `entry_ms`, `direction`, `entry_price`).
- **Transaction Cost Stress (`485` capped trades):**
  - `20 bps`: `expR = +0.1075R`, `PF = 1.1629`, `MaxDD = 18.44%`
  - `30 bps`: `expR = +0.0846R`, `PF = 1.1254`, `MaxDD = 20.51%` (exceeds `20%` DD gate at 30 bps)
  - `40 bps`: `expR = +0.0616R`, `PF = 1.0894`, `MaxDD = 22.59%`
- **Long vs Short Asymmetry (`20 bps`):**
  - `LONG` (`237` trades): `+0.0535R`, `PF = 1.0785`
  - `SHORT` (`248` trades): `+0.1591R`, `PF = 1.2490`
- **Regime Breakdown (`20 bps`):**
  - `TREND_UP` (`215`): `+0.1738R`, `PF = 1.2661`
  - `RANGE` (`58`): `+0.2134R`, `PF = 1.3223`
  - `TREND_DOWN` (`212`): `+0.0113R`, `PF = 1.0170`
- **Leave-One-Year-Out (`20 bps`):**
  - `excl_2024` (`314`): `+0.1479R` (`PF = 1.2282`)
  - `excl_2025` (`314`): `+0.0947R` (`PF = 1.1430`)
  - `excl_2026` (`342`): `+0.0822R` (`PF = 1.1229`)
- **Leave-Top-Symbol-Out & Top-3 Trades Removed:**
  - `excl_BTCUSDT` (`validation_results.json`): `+0.0857R`
  - `excl_top3_trades` (`482` trades): `+0.0928R`, `PF = 1.1397`
- **Multiple-Testing Correction (`m = 8` Signal Quality family):** `p = 0.027153` > `bonferroniAlpha = 0.00625` (**FAIL**).
- **Verdict:** **`INCONCLUSIVE` / `RESEARCH_CONTINUATION`** (passes 13/14 gates at 20 bps, fails Bonferroni `p <= 0.00625`, and `MaxDD` reaches `20.51%` at 30 bps).

### 2.2 `NX-SWING-1D-DONCHIAN-TREND-V1` (`EXP-10`, `6c454019d7daddf2`, `1d`)

- **Canonical Archive (`1,097` bars/symbol, `108` capped, `33` OOS, `nEff = 107.2`):**
  - `20 bps`: `expR = +0.2792R`, `PF = 1.4634`, `OOS expR = +0.5120R`, `OOS PF = 1.9430`, `MaxDD = 9.03%`
  - `30 bps`: `expR = +0.2688R`, `PF = 1.4418`
- **Walk-Forward (`4` folds, 27 trades/fold):** `3/4` positive (`+0.4244R`, `-0.2348R`, `+0.3444R`, `+0.5827R`).
- **Leave-Top-Symbol-Out:** `TRXUSDT` = `38.44%` of total net R (`+11.5879R` of `+30.1486R`); `excl_TRXUSDT` = `+0.1954R`.
- **Cluster Bootstrap & Multiple Testing (`m = 12` NextGen family, PCG32 2,000 iters):**
  - `clusterBootstrap95CI = [-0.018302, +0.598618]` (crosses zero — **FAIL**)
  - `oneSidedPValue = 0.038631`, `bonferroniPValueM12 = 0.463576 > 0.004167` (**FAIL**).
- **Verdict:** **`INCONCLUSIVE` / `SHADOW_ONLY`** (`EXP-10` collecting prospective daily evidence).

### 2.3 `SQ-INTRA-1H-VOL-EXP-V1` (`f2293ebe57856f7b`, `1h`)

- **Prefix Invariance:** **PASS** (`7/7` `BTCUSDT` trades exact match).
- **Cost Stress (latest live candle window, `105` capped trades):**
  - `20 bps`: `+0.1384R`, `PF = 1.2180`, `MaxDD = 13.44%`
  - `30 bps`: `+0.0949R`, `PF = 1.1433`, `MaxDD = 14.89%`
  - `40 bps`: `+0.0513R`, `PF = 1.0744`, `MaxDD = 16.32%`
- **Critical Robustness Failures:**
  - `LONG` (`50` trades): `-0.0147R`, `PF = 0.9777` (vs `SHORT` `55`: `+0.2777R`, `PF = 1.4544`).
  - `RANGE` (`18` trades): `-0.3566R`, `PF = 0.5087`.
  - **Leave-One-Year-Out `excl_2024` (`68` trades):** `-0.0469R`, `PF = 0.9337` (entire edge depends on 2024).
  - Baseline `validation_results.json`: `oosPf20 = 1.05 < 1.15`, `clusterCi95 = [-0.0265, +0.4744]`, `p = 0.133832 > 0.00625`.
- **Verdict:** **`FAILED` / `RESEARCH_CONTINUATION`** (or `RETIRE` if OOS decay persists).

---

## 3. False-Discovery & Multiple-Testing Ledger

| Experiment Family | Variants Tested | Variants Rejected / Below Gate | Family Threshold | Best Adjusted p-Value | Qualified Count |
|---|---:|---:|---|---|---:|
| Original Technical (`strategy_configs`) | 6 | 6 | — | — | 0 |
| NextGen Track A Intraday | 6 | 6 | `0.004167` (`m=12`) | `1.0` | 0 |
| NextGen Track B Swing | 6 | 6 | `0.004167` (`m=12`) | `0.463576` (`EXP-10`) | 0 |
| Signal Quality Programme | 8 | 8 | `0.006250` (`m=8`) | `0.027153` unadj. (`SQ-SWING-4H-DAILY-PULLBACK-V1`) | 0 |
| Original & External Catalogue | 5 | 5 | `0.010000` (`m=5`) | `0.712190` (`OSS-SWING-1D-ICHIMOKU-CLOUD-V1`) | 0 |
| Event Strategies | 3 | 3 (`0` runs) | — | — | 0 |
| **Total Portfolio** | **34** | **34** | — | — | **0** |
