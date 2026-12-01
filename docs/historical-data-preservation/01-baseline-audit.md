# 01. Baseline Audit — Historical Data Preservation & Research Reproducibility

**Date:** 2026-12-01T01:46:21+01:00  
**Branch:** `research/historical-data-preservation` (from `a91e9c6`)  

## 1. Host, Compression & Database Inventory

- **Compression Tooling:** `/usr/bin/zstd` available natively (plus Python stdlib `gzip`/`zlib`/`lzma`).
- **`signal_engine_staging.market_candles` Counts:**
  - `15m`: `1,333,572` | `1h`: `499,833` | `4h`: `124,963` | `1d`: `20,843`
  - `1m`: `786,018` | `5m`: `158,158`
- **Resources (`free -m`, `df -h /`, PSI):** `7941 MB` total RAM, `3155 MB` available, `457 MB` free swap; `18G` free disk (`82%` used); CPU PSI `avg60=54.30`, Memory PSI `avg60=0.60`.

## 2. Storage Architecture & Risks Identified

- **Gap Closed:** `research/evidence_reliability/snapshot_manifest.json` (`snap-7ab03c9e35977f2d`) preserved checksums and boundaries, but did not store compressed candle objects for offline/post-mutation restoration.
- **Chosen Architecture:** Content-addressed local archive under `data/research-archive/` (gitignored) using `zstd` streaming compression (`objects/sha256/<prefix>/<content-hash>.jsonl.zst`), immutable `manifests/<snapshot-id>.json`, `indexes/archive-index.json`, `staging/`, and `quarantine/`, with a strict `5 GB` free-disk reserve preflight.
