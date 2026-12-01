# 01. Baseline Audit & Repository Inspection

## 1. Repository & Git Baseline

- **Branch created**: `research/historical-evidence-independent-audit`
- **Parent commit**: `f58e042` (`research/historical-data-preservation`)
- **Pre-existing untracked files preserved**:
  - `docs/forward-validation-and-shadow-qualification/11-comprehensive-operational-verification.md`
  - `research/backfill_nextgen_checkpoint.json`

## 2. Host Resource Baseline (Before Audit Execution)

- **Memory**: `7,941 MB` total, `3,546 MB` available (`2,232 MB` free, `1,991 MB` buff/cache)
- **Swap**: `4,095 MB` total, `3,974 MB` used, `121 MB` free
- **Disk (`/dev/sda1`)**: `96G` total, `79G` used, `18G` available (`82%` used)

## 3. Existing Archive & Evidence Artifacts Inspected

- **Archive Root (`data/research-archive/`)**:
  - `manifests/snap-46d5ca6a3d242516.json` (`-r--r--r--`, `4,633` bytes)
  - `objects/sha256/e2/e27da445582d0b54bc988f37fa7f2e115145f6f36fdba3f0b45d54dffa5e7501.jsonl.zst` (`50,817,038` bytes compressed, `248,056,197` bytes uncompressed, `1,979,192` candles across `19` symbols and `4` timeframes `15m`, `1h`, `4h`, `1d`)
  - `indexes/archive-index.json` (`502` bytes)
- **Prior Programme Outputs (`research/historical_data_preservation/`, `research/evidence_reliability/`, `research/trade_evidence_completion/`)**:
  - Original evidence vs. regenerated/summary artifacts catalogued.
  - Initial code inspection already identified three concrete audit targets for deep verification:
    1. `scripts/historical_archive.py` deduplication (`deduplicated = obj_target.exists()`) trusts an existing `.jsonl.zst` object on disk without re-verifying its compressed/content SHA-256 or handling quarantine automatically on corruption.
    2. `scripts/run_historical_preservation_programme.py` (`run_selective_1m_reconstruction`) estimates 1m candles with `+ 60` instead of `+ p_ms // 60_000`, causing `oneMinCandlesExamined` (`100,305`) to slightly exceed the `100,000` ceiling, and omits parent-candle consistency checks (`max1mExit <= exitParent.high + tol`) that exist in `packages/core/src/historical-archive.ts`.
    3. Both TypeScript and Python 1m excursion reconstruction ignore `bars_1m[resolved_idx]` intra-bar adverse/favorable excursion when resolving a `TP` or `SL` exit, which requires independent causality verification in Audit 2.
