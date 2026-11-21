"""Versioned Parquet/Arrow historical research catalog (NautilusTrader ParquetDataCatalog pattern)."""

from __future__ import annotations

import hashlib
import json
import time
import tracemalloc
from pathlib import Path
from typing import Any, Iterator

import pandas as pd

CATALOG_SCHEMA_VERSION = "parquet-catalog-v1"
REQUIRED_FIELDS = ("symbol", "timeframe", "open_ms", "close_ms", "open", "high", "low", "close", "volume")


def _sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def _validate_records(df: pd.DataFrame) -> dict[str, int]:
    missing = [c for c in REQUIRED_FIELDS if c not in df.columns]
    if missing:
        raise ValueError(f"Missing required candle fields: {missing}")
    null_counts = {c: int(df[c].isna().sum()) for c in REQUIRED_FIELDS}
    if any(v > 0 for v in null_counts.values()):
        raise ValueError(f"Unexpected null values in candle fields: {null_counts}")
    if (df["close_ms"] <= df["open_ms"]).any():
        raise ValueError("Invalid candle time range: close_ms <= open_ms")
    for col in ("open", "high", "low", "close"):
        if (df[col] <= 0).any():
            raise ValueError(f"Non-positive OHLC price in column {col}")
    return null_counts


def convert_json_to_parquet(
    json_path: Path,
    catalog_dir: Path,
    dataset_id: str,
    provider: str = "binance_usdm",
    partitioned: bool = True,
) -> dict[str, Any]:
    """Deterministically convert a frozen JSON candle dataset to Parquet + manifest."""
    import pyarrow as pa
    import pyarrow.parquet as pq

    source_sha = _sha256_file(json_path)
    rows = json.loads(json_path.read_text(encoding="utf-8"))
    df = pd.DataFrame(rows)
    if df.empty:
        raise ValueError("Cannot convert empty dataset to Parquet")

    df["open_ms"] = df["open_ms"].astype("int64")
    df["close_ms"] = df["close_ms"].astype("int64")
    for col in ("open", "high", "low", "close", "volume"):
        df[col] = df[col].astype("float64")
    df["symbol"] = df["symbol"].astype("string")
    df["timeframe"] = df["timeframe"].astype("string")
    null_counts = _validate_records(df)
    df = df.sort_values(["symbol", "timeframe", "open_ms"]).reset_index(drop=True)

    catalog_dir.mkdir(parents=True, exist_ok=True)
    arrow_schema = pa.schema(
        [
            pa.field("symbol", pa.string(), nullable=False),
            pa.field("timeframe", pa.string(), nullable=False),
            pa.field("open_ms", pa.int64(), nullable=False),
            pa.field("close_ms", pa.int64(), nullable=False),
            pa.field("open", pa.float64(), nullable=False),
            pa.field("high", pa.float64(), nullable=False),
            pa.field("low", pa.float64(), nullable=False),
            pa.field("close", pa.float64(), nullable=False),
            pa.field("volume", pa.float64(), nullable=False),
        ],
        metadata={
            b"schema_version": CATALOG_SCHEMA_VERSION.encode(),
            b"dataset_id": dataset_id.encode(),
            b"source_sha256": source_sha.encode(),
            b"provider": provider.encode(),
        },
    )

    partition_stats: list[dict[str, Any]] = []
    file_hashes: dict[str, str] = {}
    total_parquet_bytes = 0

    if partitioned:
        ds_root = catalog_dir / f"dataset_version={dataset_id}"
        ds_root.mkdir(parents=True, exist_ok=True)
        for (sym, tf), grp in df.groupby(["symbol", "timeframe"], sort=True):
            part_dir = ds_root / f"symbol={sym}" / f"timeframe={tf}"
            part_dir.mkdir(parents=True, exist_ok=True)
            part_file = part_dir / "part-0.parquet"
            table = pa.Table.from_pandas(grp.reset_index(drop=True), schema=arrow_schema, preserve_index=False)
            pq.write_table(table, part_file, compression="snappy")
            rel = str(part_file.relative_to(catalog_dir))
            file_hashes[rel] = _sha256_file(part_file)
            total_parquet_bytes += part_file.stat().st_size
            partition_stats.append(
                {
                    "symbol": str(sym),
                    "timeframe": str(tf),
                    "rows": int(len(grp)),
                    "minOpenMs": int(grp["open_ms"].min()),
                    "maxCloseMs": int(grp["close_ms"].max()),
                }
            )
        target_path = ds_root
    else:
        parquet_path = catalog_dir / f"{dataset_id}.parquet"
        table = pa.Table.from_pandas(df, schema=arrow_schema, preserve_index=False)
        pq.write_table(table, parquet_path, compression="snappy")
        file_hashes[parquet_path.name] = _sha256_file(parquet_path)
        total_parquet_bytes = parquet_path.stat().st_size
        target_path = parquet_path

    manifest = {
        "schemaVersion": CATALOG_SCHEMA_VERSION,
        "datasetId": dataset_id,
        "provider": provider,
        "sourcePath": str(json_path),
        "sourceSha256": source_sha,
        "sourceBytes": int(json_path.stat().st_size),
        "parquetPath": str(target_path),
        "parquetBytes": int(total_parquet_bytes),
        "compression": "snappy",
        "partitioned": partitioned,
        "totalRows": int(len(df)),
        "symbols": sorted(df["symbol"].unique().tolist()),
        "timeframes": sorted(df["timeframe"].unique().tolist()),
        "minOpenMs": int(df["open_ms"].min()),
        "maxCloseMs": int(df["close_ms"].max()),
        "nullCounts": null_counts,
        "partitionCount": len(partition_stats),
        "partitions": partition_stats,
        "fileHashes": file_hashes,
    }
    (catalog_dir / f"{dataset_id}.manifest.json").write_text(
        json.dumps(manifest, indent=2, sort_keys=True) + "\n",
        encoding="utf-8",
    )
    return manifest


def load_parquet_candles(
    parquet_path: Path,
    symbol: str | list[str] | None = None,
    timeframe: str | list[str] | None = None,
    start_ms: int | None = None,
    end_ms: int | None = None,
    columns: list[str] | None = None,
    json_fallback: Path | None = None,
) -> pd.DataFrame:
    """Load filtered candles from Parquet (directory or file) using predicate pushdown & column projection."""
    try:
        import pyarrow.dataset as ds
    except ImportError:
        if json_fallback is not None and json_fallback.exists():
            df = pd.DataFrame(json.loads(json_fallback.read_text(encoding="utf-8")))
            if symbol is not None:
                syms = [symbol] if isinstance(symbol, str) else symbol
                df = df[df["symbol"].isin(syms)]
            if timeframe is not None:
                tfs = [timeframe] if isinstance(timeframe, str) else timeframe
                df = df[df["timeframe"].isin(tfs)]
            if start_ms is not None:
                df = df[df["open_ms"] >= int(start_ms)]
            if end_ms is not None:
                df = df[df["close_ms"] <= int(end_ms)]
            return df[columns].reset_index(drop=True) if columns else df.reset_index(drop=True)
        raise

    dataset = ds.dataset(parquet_path, format="parquet", partitioning="hive" if parquet_path.is_dir() else None)
    expr = None
    if symbol is not None:
        cond = ds.field("symbol") == symbol if isinstance(symbol, str) else ds.field("symbol").isin(symbol)
        expr = cond if expr is None else (expr & cond)
    if timeframe is not None:
        cond = ds.field("timeframe") == timeframe if isinstance(timeframe, str) else ds.field("timeframe").isin(timeframe)
        expr = cond if expr is None else (expr & cond)
    if start_ms is not None:
        cond = ds.field("open_ms") >= int(start_ms)
        expr = cond if expr is None else (expr & cond)
    if end_ms is not None:
        cond = ds.field("close_ms") <= int(end_ms)
        expr = cond if expr is None else (expr & cond)

    table = dataset.to_table(columns=columns, filter=expr)
    df = table.to_pandas()
    if "symbol" in df.columns:
        df["symbol"] = df["symbol"].astype(str)
    if "timeframe" in df.columns:
        df["timeframe"] = df["timeframe"].astype(str)
    return df


def iter_parquet_batches(parquet_path: Path, batch_size: int = 16384) -> Iterator[pd.DataFrame]:
    """Stream Parquet dataset in memory-bounded batches."""
    import pyarrow.dataset as ds

    dataset = ds.dataset(parquet_path, format="parquet", partitioning="hive" if parquet_path.is_dir() else None)
    for batch in dataset.to_batches(batch_size=batch_size):
        yield batch.to_pandas()


def verify_parquet_roundtrip(json_path: Path, parquet_path: Path) -> dict[str, Any]:
    """Verify exact row count, symbols, timeframes, timestamps, and OHLCV parity."""
    src = pd.DataFrame(json.loads(json_path.read_text(encoding="utf-8")))
    src = src.sort_values(["symbol", "timeframe", "open_ms"]).reset_index(drop=True)
    dst = load_parquet_candles(parquet_path).sort_values(["symbol", "timeframe", "open_ms"]).reset_index(drop=True)

    row_match = len(src) == len(dst)
    sym_match = bool((src["symbol"].astype(str) == dst["symbol"].astype(str)).all()) if row_match else False
    tf_match = bool((src["timeframe"].astype(str) == dst["timeframe"].astype(str)).all()) if row_match else False
    open_match = bool((src["open_ms"].astype("int64") == dst["open_ms"].astype("int64")).all()) if row_match else False
    close_ts_match = bool((src["close_ms"].astype("int64") == dst["close_ms"].astype("int64")).all()) if row_match else False
    ohlcv_match = (
        bool(
            all((src[c].astype("float64") == dst[c].astype("float64")).all() for c in ("open", "high", "low", "close", "volume"))
        )
        if row_match
        else False
    )
    return {
        "valid": row_match and sym_match and tf_match and open_match and close_ts_match and ohlcv_match,
        "sourceRows": int(len(src)),
        "parquetRows": int(len(dst)),
        "symbolsMatch": sym_match,
        "timeframesMatch": tf_match,
        "openTimestampsMatch": open_match,
        "closeTimestampsMatch": close_ts_match,
        "ohlcvExactMatch": ohlcv_match,
    }


def benchmark_catalog_loading(json_path: Path, parquet_path: Path, trials: int = 5) -> dict[str, Any]:
    """Benchmark JSON vs Parquet full, filtered, and projected loads."""
    import statistics

    def _run_bench(fn) -> dict[str, Any]:
        times: list[float] = []
        peaks: list[float] = []
        rows_loaded = 0
        for _ in range(trials):
            tracemalloc.start()
            t0 = time.perf_counter()
            res = fn()
            dt = time.perf_counter() - t0
            _, peak = tracemalloc.get_traced_memory()
            tracemalloc.stop()
            rows_loaded = len(res)
            times.append(dt)
            peaks.append(peak / (1024 * 1024))
        med_s = statistics.median(times)
        return {
            "trials": trials,
            "rows": int(rows_loaded),
            "medianSeconds": round(med_s, 4),
            "minSeconds": round(min(times), 4),
            "maxSeconds": round(max(times), 4),
            "rowsPerSecond": int(rows_loaded / max(med_s, 1e-6)),
            "medianPeakMb": round(statistics.median(peaks), 2),
        }

    return {
        "jsonFull": _run_bench(lambda: pd.DataFrame(json.loads(json_path.read_text(encoding="utf-8")))),
        "parquetFull": _run_bench(lambda: load_parquet_candles(parquet_path)),
        "parquetFilteredBtc1h": _run_bench(lambda: load_parquet_candles(parquet_path, symbol="BTCUSDT", timeframe="1h")),
        "parquetProjectedClose": _run_bench(lambda: load_parquet_candles(parquet_path, symbol="BTCUSDT", timeframe="1h", columns=["open_ms", "close"])),
    }
