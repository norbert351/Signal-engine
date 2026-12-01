# 05. Selective 1-Minute Excursion Reconstruction Design

## Problem Statement

Coarser candle timeframes (`1h`, `4h`, `1d`) cannot disambiguate intra-bar stop-loss vs. take-profit ordering when both thresholds fall within the same bar's `[low, high]` range, leaving `39,447` `BOUNDED` trades (out of `46,023` total trades) with positive excursion uncertainty.

## Architecture (`packages/core/src/historical-archive.ts`)

1. **Prioritization (`prioritizeBoundedTradesFor1m`)**:
   - Ranks `BOUNDED` trades by uncertainty width (`uncertaintyWidthR`) and selects up to the configured batch cap (`<= 500` trades, `<= 100,000` 1m candles) among symbols with local `1m` candle coverage.
2. **Causal 1m Replay (`reconstructExcursionWith1mCandles`)**:
   - Reads only local `1m` candles from `signal_engine_staging.market_candles` (`externalNetworkCalls: 0`, zero paid APIs).
   - Evaluates `[entryTime, exitTime]` sequentially at 1-minute resolution without post-exit leakage.
   - Upgrades resolved trades from `BOUNDED` to `EXACT` when 1m bar ordering unambiguously establishes stop/target sequence.
