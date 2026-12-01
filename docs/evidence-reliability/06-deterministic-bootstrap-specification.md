# 06. Deterministic Bootstrap Specification

**TypeScript:** `packages/core/src/pcg32-bootstrap.ts` (`Pcg32`, `canonicalPercentile`, `runCanonicalClusterBootstrap`)  
**Python:** `scripts/evidence_reliability.py` (`Pcg32`, `canonical_percentile`, `run_canonical_cluster_bootstrap`)  
**Artifacts:** `research/evidence_reliability/bootstrap_reference_vectors.json`, `bootstrap_parity.json`

- **PRNG:** `PCG32-XSH-RR` (`pcg32-v1`), 64-bit unsigned state (`MASK64 = 0xFFFFFFFFFFFFFFFF`), multiplier `6364136223846793005`, increment `(seq << 1) | 1`, default `seed = 42, seq = 1`.
- **Bounded Sampling:** Rejection sampling (`threshold = (-b & MASK32) % b`).
- **Percentiles:** Hyndman-Fan Type 7 linear interpolation (`idx = (n - 1) * q`).
- **Sampling Unit:** Whole clusters resampled with replacement (`iterations = 1000`, `confidenceLevel = 0.95`).
