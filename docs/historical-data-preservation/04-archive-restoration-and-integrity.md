# 04. Archive Restoration, Corruption & Missing-Object Verification

## Verification Capabilities

`scripts/historical_archive.py` and `tests/test_historical_archive.py` verify the following operational invariants:

1. **Full Integrity Check (`verify_archive_snapshot`)**: Streams the `.jsonl.zst` object through `zstd -dc`, hashes the canonical payload, and confirms both `rowCount` and `objectSha256` match the manifest.
2. **Corruption Detection**: Bit-flipping or truncating a `.jsonl.zst` object causes `verify_archive_snapshot` and `archive_health_report` to classify the snapshot under `corruptSnapshots`.
3. **Missing-Object Detection**: Removing an underlying `.jsonl.zst` object causes `archive_health_report` to classify the snapshot under `missingObjectSnapshots`.
4. **Orphan & Index Recovery (`rebuild_archive_index`)**: Reconstructs `index.json` directly from `snapshots/*/manifest.json` and detects any unreferenced objects (`orphanedCount`).

## Observed Health Summary

From `research/historical_data_preservation/archive_health.json`:

- `totalSnapshots`: `1`
- `verifiedSnapshots`: `1`
- `corruptSnapshots`: `0`
- `missingObjectSnapshots`: `0`
- `totalArchiveObjects`: `1`
- `orphanedCount`: `0`
