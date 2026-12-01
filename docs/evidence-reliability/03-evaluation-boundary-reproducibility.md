# 03. Evaluation Boundary Reproducibility

**TypeScript:** `packages/core/src/immutable-market-snapshot.ts` (`resolveFixedEvaluationSplit`)  
**Artifact:** `research/evidence_reliability/evaluation_boundary_manifest.json`

- Replaces dynamic `int(n * 0.75)` split calculation with explicit `FixedEvaluationBoundaries` (`boundaryVersion: "fixed-utc-v1"`).
- Frozen boundaries for `snap-7ab03c9e35977f2d`:
  - `TRAIN`: `1701378000000` .. `1748725200000`
  - `VAL`: `1748728800000` .. `1772402400000`
  - `OOS`: `1772406000000` .. `1796079600000`
- Any live candle arriving after `oosEndMs` resolves to `OUT_OF_RANGE`, keeping historical splits invariant under live ingestion.
