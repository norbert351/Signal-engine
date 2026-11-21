# 01 — Git and Repository Audit

**Date:** 2026-11-21  
**Integration Branch:** `feat/integrated-research-baseline`

## 1. Track Comparison & Common Ancestor
- **Previous Common Baseline:** `b4dd15e` (`feat/strategy-robustness-forward-validation`)
- **Shared Merge-Base of Both Tracks:** `aae32a5` (`feat(core,research): add consecutive-loss cooldown, Parquet catalog, vectorized screener, and Python dependence stats`)
- **Track A (`feat/research-acceleration-alpha-discovery`, HEAD `53d356c`):**
  - `613e6b9`: Partitioned Hive Parquet catalog + 5-trial benchmark
  - `8f059c1`: Vectorized NumPy/Pandas hypothesis pre-screener (`vectorized_screening/`)
  - `de11d09`: Python/TypeScript rolling walk-forward and dependence parity tests (`tests/parity/validation-fixtures.json`)
  - `8b9edcd`: Pre-registered alpha discovery (`HYP-LIQUIDITY-SWEEP-REVERSAL`, `HYP-VOLATILITY-COMPRESSION-EXPANSION`, `HYP-FUNDING-PRICE-CONFIRMATION`) + authoritative `outcome-v3` validation
  - `548e081`: Final research acceleration & alpha discovery report
  - `53d356c`: Phase 0 baseline audit
- **Track B (`feat/targeted-open-source-improvements`, HEAD `f3a0a8f`):**
  - `f3a0a8f`: Architecture, test/benchmark, and final open-source improvement reports (`docs/opensource-improvement/05..07.md`)

## 2. Commit Graph
```text
* f3a0a8f (feat/targeted-open-source-improvements)
| * 53d356c (feat/research-acceleration-alpha-discovery)
| * 548e081
| * 8b9edcd
| * de11d09
| * 8f059c1
| * 613e6b9
|/
* aae32a5 (merge-base)
* b4dd15e (feat/strategy-robustness-forward-validation)
```

## 3. Protected Dataset Hash Verification
- `full_crypto_19_dataset.json`: `bb96721fc06e6b51cd21da3c08ecaffd69cf6edac9b742efb1a6341b65719d45` (unmodified)
- `extended_crypto_19_dataset_v2.json`: `b1aaea032388c82baafb9759247f5e42e878f4be77cbdcbd0b6f1127931459c6` (unmodified)
