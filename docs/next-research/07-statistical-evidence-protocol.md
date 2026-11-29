# Phase E2: Statistical Evidence & Qualification Protocol

**Preserved Qualification Gates:** All existing qualification thresholds in `packages/core/src/qualification-engine.ts` and `packages/core/src/dependence-analysis.ts` remain **unchanged and unrelaxed**.

---

## 1. Preserved Hard Qualification Thresholds

Every candidate in Track A or Track B must independently pass ALL of:
- `totalTrades >= 100`
- `oosTrades >= 30`
- `effectiveSampleSize (N_eff) >= 30` (after 4h cluster ICC / DEFF adjustment)
- `overallPf >= 1.0` (at `20 bps` AND `30 bps` cost stress)
- `oosPf >= 1.15`
- `oosNetExpectancy > 0` AND `trainValNetExpectancy > 0`
- `maxDrawdownPct <= 20%`
- `walkForwardPositiveRatio >= 0.50`
- `crossSymbolConsistent = true`
- `clusterCi95Lower > 0` (block-bootstrap 95% CI lower bound strictly positive)
- `statisticallySignificantAfterMultipleTesting = true` (Bonferroni across `N = 12` variants: `alpha = 0.05 / 12 = 0.004167`)
- `parameterStable = true` (`+/- 10%` parameter/ATR perturbation preserves positive expectancy)

---

## 2. Portfolio-Level Correlated Exposure Simulation

Because the 19 Binance USD-M crypto perpetuals exhibit high cross-sectional BTC beta:
- Uncapped pooled trade counts (`raw trades`) overstate independent evidence.
- Both Track A and Track B must report:
  1. **Uncapped per-signal metrics** (diagnostic only).
  2. **Portfolio-capped metrics** (`maxOpenPositions = 5`, `maxSameDirectionCorrelated = 2`, `1%` risk per trade, `20 bps` & `30 bps` cost + `8h` funding).
  3. **BTC-regime breakdown** (`BTC TREND_UP`, `BTC RANGE`, `BTC TREND_DOWN`, `BTC HIGH_VOL`).
- Qualification decisions use **cluster-adjusted `N_eff`**, **block-bootstrap 95% CI**, and **portfolio-capped drawdown/expectancy**, reported separately for Track A and Track B.
