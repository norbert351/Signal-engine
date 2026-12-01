# 02. Immutable Historical Market-Data Snapshot Design

**TypeScript:** `packages/core/src/immutable-market-snapshot.ts`  
**Python:** `scripts/evidence_reliability.py` (`create_snapshot_manifest`)  
**Artifact:** `research/evidence_reliability/snapshot_manifest.json`

- Canonical ordering: `(symbol, timeframe, openTimestamp)` regardless of database row order.
- Exact decimal preservation in TS (`openDecimal`, `highDecimal`, `lowDecimal`, `closeDecimal`, `volumeDecimal`) and canonical 12-decimal formatting in Python.
- Dual SHA-256 checksums: `contentChecksum` (over canonical candle lines) and `snapshotChecksum` (over manifest metadata + `contentChecksum`), producing deterministic `snapshotId` (`snap-7ab03c9e35977f2d`).
- Live-source isolation: `frozenCandles` is deeply frozen (`Object.freeze`) and `LEGACY_UNFROZEN` tags legacy exports explicitly.
