# 04. Audit 3: Retrieval Budget & Data Provenance Audit

## Accounting (`retrieval_budget_and_provenance.json`)

- **Existing local `1m` records in `signal_engine_staging.market_candles`**: `794,112` across `19` symbols:
  - `binance_usdm_backfill`: `643,480` (ingested `2026-11-28`, prior to the `2026-12-01` preservation programme)
  - `binance_usdm`: `150,575` (continuous EXP-08/09 ingestion `2026-11-17` to `2026-12-01`)
- **New `1m` records ingested by preservation programme**: `0`
- **External records retrieved**: `0` (AST source inspection confirms `0` network imports in `run_historical_preservation_programme.py` and `historical_archive.py`; qualified by lack of historical packet capture).
- **Records examined by prior programme**: `100,305` (`96,258` used up to resolution across `135` trades).
- **Budget Overrun Finding (`+305` examined candles over `100,000` ceiling)**:
  - *Root cause*: Both `prioritizeBoundedTradesFor1m` (`packages/core/src/historical-archive.ts`) and `run_selective_1m_reconstruction` (`scripts/run_historical_preservation_programme.py`) estimated the exit-candle 1m window as `+ 60` minutes instead of `period_ms // 60_000` (underestimating `4h` by `180` bars and `1d` by `1,380` bars), and lacked a hard cumulative examined-candle stop.
  - *Fix*: Both TS and Python now compute timeframe-exact exit-candle minutes (`15/60/240/1440`), and `run_selective_1m_reconstruction` enforces `if total_1m_examined + len(bars_1m) > max_1m_candles` before admitting a trade's `1m` window.
