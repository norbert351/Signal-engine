# 16. Audit C: Retrieval Budget & Provenance Verification

## 1. Reconciliation of `market_candles` (`timeframe = '1m'`) Source Counts

The prior report cited `643,480` (`binance_usdm_backfill`) + `150,575` (`binance_usdm`) alongside a total of `794,112` local `1m` records. Direct inspection of `retrieval_budget_and_provenance.json` and live Postgres resolves the apparent discrepancy:

- At `07:50 UTC` (`task-1907`): `643,480` (`binance_usdm_backfill`) + `150,575` (`binance_usdm`) = `794,055` rows.
- At `07:51 UTC` (`audit_retrieval_budget.py`): `643,480` (`binance_usdm_backfill`) + `150,632` (`binance_usdm`) = **`794,112` rows** (`+57` rows = `19 symbols * 3 minutes` of live `EXP-08/09` `1m` ingestion).
- At `08:54 UTC` (current audit): `643,480` (`binance_usdm_backfill`) + `151,829` (`binance_usdm`) = `795,309` rows.
- `binance_usdm_backfill` (`643,480`) has remained static since `2026-11-28 08:52:23+00`.

## 2. Distinct Accounting Categories

1. **Local `1m` records existing before programme**: `794,112` (at `07:51 UTC` audit snapshot)
2. **External records retrieved by preservation programme**: `0`
3. **New `1m` records ingested by preservation programme**: `0`
4. **Records examined by prior programme**: `100,305` (`+305` overrun over `100,000` ceiling, remediated in `8d7dcea`)
5. **Records used up to resolution across 135 trades**: `96,258` (`4,047` post-resolution exit-bar `1m` candles examined but excluded from pre-exit excursion)

## 3. Budget Enforcement Tests & Network Qualification

- `tests/test_excursion_and_budget_audit.py` (`6` tests passing) verifies timeframe-exact `15m/1h/4h/1d` estimation, single-trade vs. cumulative cap enforcement, and hard post-query stop before candle `100,001`.
- **Network isolation qualification**: Static AST inspection confirms `0` network imports in `run_historical_preservation_programme.py` and `historical_archive.py`. Because historical packet captures do not exist, zero historical network activity is inferred from static inspection + `ingested_at` provenance rather than live packet telemetry.
