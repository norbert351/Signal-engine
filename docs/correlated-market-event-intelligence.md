# Correlated Market Event Intelligence (Stage 8)

**Module:** [packages/core/src/correlated-events.ts](file:///home/deploy/Signal-engine/packages/core/src/correlated-events.ts)  
**Persistence:** `market_event_clusters`

---

## 1. Market Event Clustering (`clusterMarketEvents`)
Groups canonical market events across `>= 3` instruments occurring on the same timeframe within a configurable window (`windowMs = 3,600,000` / 1h) using only information available at `<= evaluationTimestamp`:
- Computes deterministic `clusterKey` (`clu_<24-hex>`), `dominantDirection`, `leadInstrument` (prioritizing `BTCUSDT` when present), `directionalAlignmentPct`, `avgBtcCorrelation` (from historical log returns `<= evaluationTimestamp`), and `evidenceStrength`.

## 2. Advisory Hypothetical Exposure (`computeAdvisoryExposure`)
Reports hypothetical aggregate exposure diagnostics:
- `exposureScope: "HYPOTHETICAL_SIGNAL_EXPOSURE_ONLY"`
- `actualUserAccountExposureKnown: false`
- `concurrentSignals`, `symbolConcentration`, `directionalConcentrationPct`, `correlationConcentrationPct`, `marketWideConcentrationPct`, `potentialSimultaneousLossR`, and advisory warnings.
- **Non-Suppressive:** Produces diagnostics and warnings only; does not auto-suppress signals based on unvalidated correlation thresholds.
