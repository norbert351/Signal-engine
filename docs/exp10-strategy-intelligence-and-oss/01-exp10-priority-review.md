# 01. EXP-10 Independent Review & Controlled Shadow Readiness

## Registration & Frozen Baseline

- **Experiment ID**: `EXP-10-SWING-1D-DONCHIAN-SHADOW-V1`
- **Registration ID**: `dfdd60ad-f318-4641-9154-27affa04d385`
- **Strategy**: `NX-SWING-1D-DONCHIAN-TREND-V1` (`1.0.0`, hash `6c454019d7daddf2`)
- **DB State**: `OWNER_APPROVED`, `started_at = NULL`, `0` crons, `EXP10_ENABLED` unset

## Archive-Only Independent Reproduction (`research/exp10_priority_review/exp10_independent_review.json`)

- **Archive Snapshot**: `snap-46d5ca6a3d242516` (`1d` candles across `19` symbols)
- **TypeScript/Python Parity**: `403` raw trades, `108` capped trades (`49` TRAIN, `26` VAL, `33` OOS), `rawAndCappedCountsMatch: true`
- **Expectancy & Profit Factor**:
  - Gross expectancy: `+0.3542R` (`PF 1.6241`)
  - Net expectancy (`20bps + funding`): `+0.2792R` (`PF 1.4634`, `OOS +0.5120R`, `OOS PF 1.9430`)
  - Net expectancy (`30bps + funding`): `+0.2688R` (`PF 1.4418`)
  - Max drawdown (`20bps`): `9.03%`
- **Walk-Forward & Cross-Symbol Concentration**:
  - `3/4` positive folds (`+0.4244R`, `-0.2348R`, `+0.3444R`, `+0.5827R`)
  - `11/19` positive symbols
  - **`TRXUSDT` concentration**: `13` trades contributing `+11.5879R` (`38.44%` of total `+30.1486R` net R). Excluding `TRXUSDT`, net expectancy drops from `+0.2792R` to `+0.1954R`.
- **Statistical Uncertainty**:
  - Cluster-adjusted `95%` bootstrap CI: `[-0.0183R, +0.5986R]` (`97` clusters, `SE = 0.158`, `nEff = 107.2`)
  - Bonferroni-adjusted p-value (`m=12`): `0.463576` (fails `<= 0.004167` threshold)

## Readiness Decision

**`READY FOR OWNER ACTIVATION`** — All shadow infrastructure, fail-closed `EXP10_ENABLED` guards, TS/Python parity, and monitoring alerts are verified ready. Statistically, EXP-10 remains **unqualified for live signal delivery** due to Bonferroni multiple-testing failure and `TRXUSDT` return concentration, making prospective shadow evaluation the appropriate next step upon explicit owner authorization.
