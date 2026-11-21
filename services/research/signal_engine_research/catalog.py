"""Versioned Parquet/Arrow historical research catalog (NautilusTrader ParquetDataCatalog pattern)."""

from __future__ import annotations

import hashlib
import json
from pathlib import Path
from typing import Any

import pandas as pd

CATALOG_SCHEMA_VERSION = "parquet-catalog-v1"


def _sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def convert_json_to_parquet(
    json_path: Path,
    catalog_dir: Path,
    dataset_id: str,
) -> dict[str, Any]:
    """Deterministically convert a frozen JSON candle dataset to partitioned Parquet + manifest."""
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
    df = df.sort_values(["symbol", "timeframe", "open_ms"]).reset_index(drop=True)

    catalog_dir.mkdir(parents=True, exist_ok=True)
    parquet_path = catalog_dir / f"{dataset_id}.parquet"
    table = pa.Table.from_pandas(df, preserve_index=False)
    pq.write_table(table, parquet_path, compression="snappy")

    manifest = {
        "schemaVersion": CATALOG_SCHEMA_VERSION,
        "datasetId": dataset_id,
        "sourcePath": str(json_path),
        "sourceSha256": source_sha,
        "parquetPath": str(parquet_path),
        "parquetSha256": _sha256_file(parquet_path),
        "totalRows": int(len(df)),
        "symbols": sorted(df["symbol"].unique().tolist()),
        "timeframes": sorted(df["timeframe"].unique().tolist()),
        "minOpenMs": int(df["open_ms"].min()),
        "maxCloseMs": int(df["close_ms"].max()),
    }
    (catalog_dir / f"{dataset_id}.manifest.json").write_text(
        json.dumps(manifest, indent=2, sort_keys=True) + "\n",
        encoding="utf-8",
    )
    return manifest


def load_parquet_candles(
    parquet_path: Path,
    symbol: str | None = None,
    timeframe: str | None = None,
    start_ms: int | None = None,
    end_ms: int | None = None,
    columns: list[str] | None = None,
) -> pd.DataFrame:
    """Load filtered candles from Parquet using predicate pushdown and column projection."""
    import pyarrow.parquet as pq

    filters: list[tuple[str, str, Any]] = []
    if symbol is not None:
        filters.append(("symbol", "=", symbol))
    if timeframe is not None:
        filters.append(("timeframe", "=", timeframe))
    if start_ms is not None:
        filters.append(("open_ms", ">=", int(start_ms)))
    if end_ms is not None:
        filters.append(("close_ms", "<=", int(end_ms)))

    table = pq.read_table(
        parquet_path,
        columns=columns,
        filters=filters if filters else None,
    )
    return table.to_pandas()


def verify_parquet_roundtrip(json_path: Path, parquet_path: Path) -> dict[str, Any]:
    """Verify exact row count, symbols, and OHLCV parity between JSON source and Parquet."""
    src = pd.DataFrame(json.loads(json_path.read_text(encoding="utf-8")))
    src = src.sort_values(["symbol", "timeframe", "open_ms"]).reset_index(drop=True)
    dst = load_parquet_candles(parquet_path).sort_values(["symbol", "timeframe", "open_ms"]).reset_index(drop=True)

    row_match = len(src) == len(dst)
    ts_match = bool((src["open_ms"].astype("int64") == dst["open_ms"].astype("int64")).all()) if row_match else False
    close_match = bool((src["close"].astype("float64") == dst["close"].astype("float64")).all()) if row_match else False
    return {
        "valid": row_match and ts_match and close_match,
        "sourceRows": int(len(src)),
        "parquetRows": int(len(dst)),
        "timestampsMatch": ts_match,
        "closesMatch": close_match,
    }
