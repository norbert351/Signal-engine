# 05. Portfolio and Correlation Audit

**Status:** PASS WITH REMEDIATION (timestamp-aligned correlation helper & explicit min-observation enforcement)

## 1. Audited Functions

- `computeRollingReturnCorrelation` (`packages/core/src/nextgen-signal-portfolio-intel.ts`)
- `evaluateHypotheticalPortfolioAdvisory` (`packages/core/src/nextgen-signal-portfolio-intel.ts`)
- `evaluatePortfolioRiskAndConcentration` (`packages/core/src/entry-exit-portfolio-risk.ts`)

## 2. Findings

1. **Hypothetical-Only Invariants:**
   - `evaluateHypotheticalPortfolioAdvisory` hard-locks `hypotheticalOnly: true` and `actualAccountExposureKnown: false`.
   - `buildNextGenSignalIntelligence` hard-locks `tradingExecution: false` and `hypotheticalOnly: true`.
2. **Concentration Checks:**
   - Tracks `maxConcurrentOpen`, `maxSameDirection`, `directionalConcentrationPct` (`LONG` vs `SHORT`), `byRegimeCount`, `byStrategyCount`, `byTimeframeCount`, and `topSymbolPositiveSharePct`.
   - Warns when `activeCount >= 3` and directional concentration `> 65%`, or `topSymbolPositiveSharePct > 50%`.
3. **Drawdown & Equity Sequence:**
   - `evaluatePortfolioRiskAndConcentration` sorts trades by `entryTimeMs` and computes sequential multiplicative drawdown (`eq *= Math.max(0.01, 1 + x.netR * x.riskPct)`). This is an explicit hypothetical fixed-fractional simulation, not real exchange margin/account balance.
4. **Correlation Alignment Limitation (Remediate):**
   - `computeRollingReturnCorrelation(seriesA, seriesB, window = 20)` aligns by positional array index (`Math.min(a.length, b.length)`). If one symbol has missing bars, positional alignment correlates mismatched timestamps. We will add `computeTimestampedRollingCorrelation` so timestamp-keyed return series align strictly by timestamp intersection before computing Pearson correlation.
