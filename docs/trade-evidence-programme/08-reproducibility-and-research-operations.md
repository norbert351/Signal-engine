# 08. Reproducibility and Research Operations

**Runner:** `scripts/run_trade_evidence_programme.py`  
**Manifest:** `research/trade_evidence_programme/trade_evidence_manifest.json`  
**Status:** Implemented & Verified  

- Single-instance `fcntl.flock` (`/tmp/se-trade-evidence-programme.lock`), `os.nice(10)`, `bf.check_preflight()` resource guard, and atomic temp-file + `fsync` + `os.replace` writes.
- Deterministic `trade_evidence.jsonl` SHA-256 prefix (`66960b187c5392cb` across 14,502 raw trades / 14 strategies), deterministic tie-break ordering `(entryMs, symbol, exitMs, tradeId)`, and deterministic bootstrap (`seed = 42`, `iterations = 1000`).
- `trade_evidence.jsonl` (14 MB) is gitignored to keep the repository lean and is deterministically regenerable on demand via `python3 scripts/run_trade_evidence_programme.py`.
