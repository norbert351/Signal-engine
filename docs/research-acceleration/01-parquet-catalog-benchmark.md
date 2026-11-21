# Phase 1: Reproducible Parquet Historical Research Catalog

## Summary
- **Source Dataset:** `extended_crypto_19_dataset_v2.json` (`304,304` candles, `49,031,694` bytes, SHA-256 `b1aaea032388c82baafb9759247f5e42e878f4be77cbdcbd0b6f1127931459c6`)
- **Parquet Catalog:** Partitioned Hive layout (`dataset_version=extended-crypto-19-v2/symbol=<SYM>/timeframe=<TF>/part-0.parquet`), `76` partitions (`19` symbols × `4` timeframes: `15m`, `1h`, `4h`, `1d`), `snappy` compression, `13,435,252` bytes (**3.65x disk reduction**).
- **Round-Trip Validation:** `valid=true` (`304,304` rows, 0 nulls across all 9 columns, exact match on symbols, timeframes, open/close timestamps, and OHLCV values).

## 5-Trial Loading Benchmark

| Mode | Rows | Median Time (s) | Min / Max (s) | Throughput (rows/s) | Median Peak RAM (MB) | Speedup vs Full JSON |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| JSON Full | 304,304 | 12.6845 | 11.7686 / 16.4696 | 23,990 | 219.83 | 1.00x |
| Parquet Full | 304,304 | 1.0600 | 1.0125 / 1.1025 | 287,067 | 35.83 | 11.97x |
| Parquet Filtered (`BTCUSDT` `1h`) | 8,759 | 0.0818 | 0.0502 / 0.0896 | 107,055 | 1.04 | 155.07x |
| Parquet Projected (`BTCUSDT` `1h`, `close` only) | 8,759 | 0.0140 | 0.0130 / 0.0175 | 625,555 | 0.01 | 906.04x |

## Implementation
- [catalog.py](file:///home/deploy/Signal-engine/services/research/signal_engine_research/catalog.py)
- [export_parquet_catalog.py](file:///home/deploy/Signal-engine/services/research/scripts/export_parquet_catalog.py)
- [test_catalog_screener_dependence.py](file:///home/deploy/Signal-engine/services/research/tests/test_catalog_screener_dependence.py)
