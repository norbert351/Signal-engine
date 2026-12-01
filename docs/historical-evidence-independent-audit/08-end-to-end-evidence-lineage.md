# 08. End-to-End Evidence Lineage

Traced `NX-SWING-1D-DONCHIAN-TREND-V1` (`TRACK_B_SWING`) across all layers (`end_to_end_evidence_lineage.json`):

1. **Snapshot Manifest**: `snap-46d5ca6a3d242516` (`snapshotChecksum: 46d5ca6a3d2425166b0ef29c55a2038189ec072669434bae82cc44cc32c0a5f4`)
2. **Archive Object**: `objects/sha256/e2/e27da445582d0b54bc988f37fa7f2e115145f6f36fdba3f0b45d54dffa5e7501.jsonl.zst` (`compressedSha256: 721b2a18f0bcd5be69bbd40e2a043d77a026911b4787394743b0a6298bad4917`)
3. **Restored Dataset**: `1,979,192` candles (`canonicalContentChecksum: e27da445582d0b54bc988f37fa7f2e115145f6f36fdba3f0b45d54dffa5e7501`)
4. **Evaluation Boundaries**: `[1701302400000, 1796084100000]`
5. **Trade Generation (Live DB Blocked)**: `403` raw trades, `108` accepted trades
6. **Chronological Replay**: `netExpectancyR: 0.2792`, `maxDrawdownPct: 8.7235`
7. **Clustering & $N_{\text{eff}}$**: `clusterCount: 97`, `effectiveSampleSize: 95.36`
8. **PCG32-XSH-RR Bootstrap**: `seed=42, seq=1`, `95% CI: [-0.0429, 0.6475]`
9. **Dashboard**: `GET /nextgen/trade-evidence` (`ng-trade-evidence-api-v4`)
