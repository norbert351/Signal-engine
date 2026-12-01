# 07. TypeScript / Python Parity Report

**Artifacts:** `research/evidence_reliability/bootstrap_reference_vectors.json`, `bootstrap_parity.json`

- **PRNG Reference Vectors (`seed=42, seq=1`, 16 `uint32` outputs):** 100% bit-for-bit identical between TypeScript `Pcg32` and Python `Pcg32`.
- **Cluster Bootstrap (`boot-v1`, 1000 resamples, 10 unequal clusters):**
  - `sampledIndicesPreview`: `[1, 2, 4, 9, 6, 0, 0, 2, 5, 4, 2, 0, 1, 3, 2, 0]` — **EXACT MATCH**
  - `mean`: `0.363268 == 0.363268` — **EXACT MATCH**
  - `standardError`: `0.15011 == 0.15011` — **EXACT MATCH**
  - `lowerBound`: `0.074875 == 0.074875` — **EXACT MATCH**
  - `upperBound`: `0.654545 == 0.654545` — **EXACT MATCH**
