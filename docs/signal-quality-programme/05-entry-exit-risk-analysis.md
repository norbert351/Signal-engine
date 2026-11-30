# Phase 4: Entry, Exit & Portfolio Risk Analysis

**Module:** [entry-exit-portfolio-risk.ts](file:///home/deploy/Signal-engine/packages/core/src/entry-exit-portfolio-risk.ts)  
**Tests:** [signal-quality-programme.spec.ts](file:///home/deploy/Signal-engine/packages/core/src/signal-quality-programme.spec.ts)

## Implemented Analytics
- **Entry & Excursion (`analyzeEntryExecutionAndExcursion`):** Separates `HISTORICAL_BACKTEST` vs `PROSPECTIVE_SHADOW`, measuring `entryDelayMs`, `slippageVsSignalBps`, `slippageVsNextOpenBps`, **MFE** (`mfeR`, `mfePct`), and **MAE** (`maeR`, `maePct`).
- **Portfolio Risk & Concentration (`evaluatePortfolioRiskAndConcentration`):** Tracks `maxConcurrentOpen`, `maxSameDirection`, `maxRiskPerPositionPct`, `bySectorGroup`, `topSymbol`, `topSymbolPositiveSharePct`, `netExpectancyExcludingTopSymbolR`, and `maxDrawdownExcludingTopSymbolPct`.
- **EXP-10 Isolation:** EXP-10's frozen stop, target, and `PROSPECTIVE_LIVE_PRICE_AT_EVAL` rules remain unchanged.
