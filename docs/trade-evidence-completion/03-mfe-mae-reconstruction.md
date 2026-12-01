# 03. MFE and MAE Excursion Reconstruction

**TypeScript Module:** `packages/core/src/excursion-and-exit-regime.ts` (`reconstructTradeExcursion`)  
**Python Implementation:** `scripts/run_trade_evidence_programme.py` (`reconstruct_excursion_and_exit_regime`)  
**Artifacts:** `research/trade_evidence_completion/reconstruction_coverage.json`, `reconstruction_exceptions.json`, `manual_verification_fixtures.json`

## 1. Methodology & Candle Boundaries

- **Holding Window:** Strictly `entry_ms <= bar.open_ms <= exit_ms` (no pre-entry or post-exit candles included).
- **Initial Risk Normalization:** `initialRisk = |entryPrice - initialStopPrice|`; `mfeR = mfePrice / initialRisk`, `maeR = maePrice / initialRisk`.
- **Ambiguity Handling:** Trades where `exitReason == "AMBIGUOUS_SL"` or both stop and target are breached on the exit candle are tagged `INTRABAR_ORDER_AMBIGUOUS` while preserving the conservative `-1.0R` outcome.
- **Note on `SL` Exits:** Full OHLC candle extremes during the exit bar can exceed `1.0R` MAE when an intrabar wick spikes past `initialStopPrice` before the candle closes.

## 2. Coverage Across All 46,021 Trades (20 Strategies)

- `mfeReconstructedCount`: **46,021 / 46,021 (`100.0%`)**
- `maeReconstructedCount`: **46,021 / 46,021 (`100.0%`)**
- `RECONSTRUCTED`: **46,005**
- `INTRABAR_ORDER_AMBIGUOUS`: **16**
- `manual_verification_fixtures.json`: **25** trades spanning `LONG`, `SHORT`, `SL`, `TP`, `TIME`, `15m`/`1h`/`4h`/`1d` timeframes.
