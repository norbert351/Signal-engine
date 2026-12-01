# 02. Audit 1: Archive Multi-Snapshot Integrity & Restoration

## Defects Found & Remediated

1. **Deduplication without existing-object verification (`scripts/historical_archive.py`)**:
   - *Before*: `create_archive_snapshot` checked `if obj_target.exists(): deduplicated = True` and deleted `staged_zst` without verifying the existing object's decompressed SHA-256.
   - *Fix*: `create_archive_snapshot` now streams `obj_target` through `zstd -d` and verifies its SHA-256 against `content_checksum`; if corrupt, it moves the corrupt file to `quarantine/` and promotes the verified staged object.
2. **Unchecked `snapshotChecksum` and symbol/timeframe counts in `verify_archive_snapshot`**:
   - *Before*: Metadata tampering (`symbolUniverse`, `countsBySymbolTimeframe`, `snapshotChecksum`) or duplicate `archiveObjects` entries were not rejected.
   - *Fix*: Added `_compute_snapshot_checksum`, duplicate object reference detection, and per-symbol/timeframe count verification.
3. **Non-atomic restoration**:
   - *Fix*: `restore_archive_snapshot` now writes to `.tmp_restore_*.jsonl` and atomically renames via `os.replace` only after checksum and row-count verification; added `quarantine_corrupt_snapshot`.

## Verification Results (`archive_multi_snapshot_audit.json`, `archive_corruption_tests.json`, `archive_restoration_audit.json`)

- **Production snapshot (`snap-46d5ca6a3d242516`)**: `VERIFIED` by both `verify_archive_snapshot` and the independent verifier (`independent_verify_snapshot`), `1,979,192` candles.
- **5 Controlled Snapshots**: Initial, identical deduplicated, added candles, corrected candles, and different universe — all `5/5` `VERIFIED`, `verifiersAgree: true`.
- **3 Independent Restorations (with missing-index rebuild)**: `3/3` `RESTORED_AND_VERIFIED` with exact checksum and row-count equality.
- **8 Corruption Scenarios + Interrupted Creation + Interrupted Restoration + Quarantine**: `100%` detected; `0` corrupt snapshots ever marked `VERIFIED`; `0` partial files left after interrupted creation or restoration.
