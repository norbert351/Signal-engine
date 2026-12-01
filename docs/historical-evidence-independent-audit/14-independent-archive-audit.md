# 14. Audit A: Independent Archive Verification

## 1. Independent Shell-Level Verification of Production Snapshot `snap-46d5ca6a3d242516`

Without invoking `scripts/historical_archive.py` or `scripts/audit_archive.py`:

- **Compressed SHA-256 (`sha256sum`)**: `721b2a18f0bcd5be69bbd40e2a043d77a026911b4787394743b0a6298bad4917`
- **Decompressed SHA-256 (`zstd -dc | sha256sum`)**: `e27da445582d0b54bc988f37fa7f2e115145f6f36fdba3f0b45d54dffa5e7501`
- **Decompressed Row Count (`zstd -dc | wc -l`)**: `1,979,192`

## 2. Shared Dependency Analysis Between Production & Audit Verifiers

- `scripts/audit_archive.py` (`independent_verify_snapshot`) does **not** call `historical_archive.verify_archive_snapshot`. It independently reads the manifest, recomputes `snapshotChecksum`, verifies `compressedChecksum`, decompresses with `zstd -d`, and validates canonical lines, ordering, duplicates, and symbol/timeframe counts.
- **Shared dependency documented**: Both verifiers rely on the `arch-snap-v1` / `canon-dec-v1` manifest schema and `/usr/bin/zstd`, and the 5 controlled snapshot fixtures in `audit_archive.py` are created via `historical_archive.create_archive_snapshot` in an isolated temporary directory (distinct from the single production snapshot `snap-46d5ca6a3d242516`).

## 3. Reproduced Multi-Snapshot, Restoration & Corruption Results

- `5/5` controlled test snapshots (`s1_initial`, `s2_identical_dedup`, `s3_added`, `s4_corrected`, `s5_diff_universe`) passed both verifiers (`verifiersAgree: true`).
- `3/3` independent restorations (after deleting and rebuilding `archive-index.json`) passed checksum and exact row-count verification.
- `8/8` corruption cases + interrupted creation + interrupted restoration + quarantine detected cleanly (`0` corrupt snapshots marked `VERIFIED`).
- `tests/test_historical_archive.py` + `tests/test_historical_archive_audit.py`: `4` tests ran in `0.529s`, `OK`.
