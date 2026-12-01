# 07. Deterministic PCG32-XSH-RR Bootstrap Stress Testing

## Algorithm & Cross-Language Parity

`packages/core/src/historical-archive.ts` (`runBootstrapStressSuite`) and `scripts/run_historical_preservation_programme.py` implement identical `PCG32-XSH-RR` (`pcg32-v1`, `boot-v1`) cluster-bootstrap resampling, verified by unit tests for exact TypeScript/Python parity across seeds and cluster structures.

## 46,023-Trade Scale Stress Test (`research/historical_data_preservation/bootstrap_stress_report.json`)

- `prngAlgorithm`: `PCG32-XSH-RR`
- `prngVersion`: `pcg32-v1`
- `bootstrapSpecVersion`: `boot-v1`
- `seed`: `42`, `seq`: `1`
- `iterations`: `200`
- `clusterCount`: `1,500`
- `confidenceLevel`: `0.95`
- `mean`: `0.099992`
- `standardError`: `0.00005` (`5e-05`)
- `lowerBound`: `0.099893`
- `upperBound`: `0.100073`
- `runtimeSeconds`: `0.656s`
