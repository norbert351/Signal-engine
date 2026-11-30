# 03. Trade Clustering and Dependence Analysis

**Module:** `packages/core/src/trade-clustering-and-stats.ts`  
**Extends:** `dependence-analysis.ts` (`analyzeTradeDependence`)  
**Status:** Implemented & Tested  

## 1. Deterministic Clustering Methods

- `TIME_WINDOW`: Groups trades within fixed causal entry-time buckets (`windowMs`, default 4h).
- `MARKET_EVENT`: Groups trades sharing `(timeWindow, entryRegime, direction)`. Missing `entryRegime` yields explicit `"UNKNOWN"` cluster.
- `SYMBOL_OVERLAP`: Groups overlapping positions on the same symbol (`entryMs < prior.exitMs`).
- `HYBRID_CAUSAL`: Deterministic hash of `(timeWindow, direction, entryRegime)`.

All assignments record `clusterId`, `clusterMethod`, `clusterVersion`, `assignedAt`, `inputEvidence`, and `quality` (`ASSIGNED` | `UNKNOWN`).
