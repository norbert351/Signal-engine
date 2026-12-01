# 03. Snapshot Schema & Manifest Contract

## Snapshot Manifest Fields

Each snapshot manifest written by `scripts/historical_archive.py` conforms to a deterministic schema:

- `snapshotId`: `snap-<16-hex>` derived from the content digest.
- `objectSha256`: Full 64-character SHA-256 digest of the canonical candle JSONL payload.
- `rowCount`: Exact integer count of archived candle rows (`1,979,192` in `snap-46d5ca6a3d242516`).
- `compressedBytes`: Size of `.jsonl.zst` archive object (`50,817,038`).
- `uncompressedBytes`: Exact byte length of the canonical JSONL stream (`248,056,197`).
- `compressionRatio`: `uncompressedBytes / compressedBytes` (`4.88`).
- `restoredChecksum`: Deterministic SHA-256 verification digest on restoration (`e27da445582d0b54bc988f37fa7f2e115145f6f36fdba3f0b45d54dffa5e7501`).

## Safety & Path Containment

- `safe_resolve_under` enforces strict path containment inside `data/research-archive/` so malformed snapshot IDs or object digests cannot traverse outside the archive root.
- `check_disk_reserve` validates available filesystem headroom (`17.86 GB` free on `/dev/sda1`) prior to writing new snapshots.
- All snapshot manifests and object files are marked read-only (`0o444`) immediately after creation.
