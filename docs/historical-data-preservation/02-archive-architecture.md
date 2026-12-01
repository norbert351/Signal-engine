# 02. Archive Architecture

## Content-Addressed Immutable Storage Design

Historical candle datasets are stored in a content-addressed, immutable local archive under `data/research-archive/` (excluded from Git via `.gitignore`).

### Directory Layout

- `data/research-archive/objects/<sha256[:2]>/<sha256>.jsonl.zst` — compressed canonical JSONL candle streams, permissions locked to `0o444`.
- `data/research-archive/snapshots/<snapshot_id>/manifest.json` — immutable snapshot metadata (`0o444`), recording `snapshotId`, `objectSha256`, `rowCount`, `compressedBytes`, `uncompressedBytes`, `compressionRatio`, `symbols`, `timeframes`, and `createdAt`.
- `data/research-archive/index.json` — rebuildable index mapping `snapshotId` to manifest paths and object digests.

### Compression & Integrity

- **Compression**: Native `/usr/bin/zstd` streaming compression (`4.88x` achieved on canonical candle JSONL: `248,056,197` uncompressed bytes -> `50,817,038` compressed bytes).
- **Content Addressing**: SHA-256 computed over canonical sorted candle rows (`symbol`, `timeframe`, `timestamp` ordering), ensuring deterministic object keys and deduplication.
- **Immutability & Verification**: `scripts/historical_archive.py` provides `create_archive_snapshot`, `verify_archive_snapshot`, `restore_archive_snapshot`, `archive_health_report`, `rebuild_archive_index`, `safe_resolve_under`, and `check_disk_reserve`.

### Observed Production Snapshot (`snap-46d5ca6a3d242516`)

- `rowCount`: `1,979,192` candles
- `totalSnapshots`: `1`
- `verifiedSnapshots`: `1`
- `corruptSnapshots`: `0`
- `missingObjectSnapshots`: `0`
- `totalArchiveObjects`: `1`
- `orphanedCount`: `0`
- `totalCompressedBytes`: `50,817,038` (`50.8 MB`)
- `estimatedUncompressedBytes`: `248,056,197` (`248.1 MB`)
- `compressionRatio`: `4.88`
- `freeGb`: `17.86`
