# 06. Selective 1-Minute Excursion Reconstruction Results

## Observed Run Metrics (`research/historical_data_preservation/selective_1m_reconstruction.json`)

- **Total trades in dataset**: `46,023`
- **Before selective 1m pass**:
  - `EXACT`: `6,560`
  - `BOUNDED`: `39,447`
  - `AMBIGUOUS`: `16`
- **Local `1m` symbol availability**: `19` symbols in local PostgreSQL `market_candles`
- **Batch execution**:
  - `selectedFor1mResolution`: `135`
  - `oneMinCandlesExamined`: `100,305`
  - `resolvedExactVia1m`: `135` (`100%` of selected batch)
  - `remainingBoundedInBatch`: `0`
  - `failed1mValidation`: `0`
  - `externalNetworkCalls`: `0`
- **After selective 1m pass**:
  - `EXACT`: `6,695` (`+135`)
  - `BOUNDED`: `39,312` (`-135`)
  - `AMBIGUOUS`: `16`
- **Uncertainty reduction in selected batch**:
  - `avgUncertaintyWidthBeforeR`: `1.5509R`
  - `avgUncertaintyWidthAfterR`: `0.0R`
- **Runtime**: `81.998s`
