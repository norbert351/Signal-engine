#!/usr/bin/env python3
"""Export extended_crypto_19_dataset_v2.json to partitioned Parquet, verify round-trip, and benchmark."""

from __future__ import annotations

import json
import sys
from pathlib import Path

from signal_engine_research.catalog import (
    benchmark_catalog_loading,
    convert_json_to_parquet,
    verify_parquet_roundtrip,
)

DEFAULT_JSON = Path(
    "/home/deploy/.gemini/antigravity-cli/brain/9a3de71a-4dbc-400b-92c5-43953cbe9c3a/scratch/extended_crypto_19_dataset_v2.json"
)
DEFAULT_CATALOG_DIR = Path(
    "/home/deploy/.gemini/antigravity-cli/brain/9a3de71a-4dbc-400b-92c5-43953cbe9c3a/scratch/parquet_catalog"
)


def main() -> int:
    json_path = Path(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT_JSON
    catalog_dir = Path(sys.argv[2]) if len(sys.argv) > 2 else DEFAULT_CATALOG_DIR
    dataset_id = sys.argv[3] if len(sys.argv) > 3 else "extended-crypto-19-v2"

    manifest = convert_json_to_parquet(json_path, catalog_dir, dataset_id, partitioned=True)
    roundtrip = verify_parquet_roundtrip(json_path, Path(manifest["parquetPath"]))
    if not roundtrip["valid"]:
        raise RuntimeError(f"Round-trip verification failed: {roundtrip}")
    bench = benchmark_catalog_loading(json_path, Path(manifest["parquetPath"]), trials=5)

    summary = {"manifest": {k: v for k, v in manifest.items() if k not in ("partitions", "fileHashes")}, "roundtrip": roundtrip, "benchmark": bench}
    (catalog_dir / f"{dataset_id}.benchmark.json").write_text(json.dumps(summary, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(summary, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
