# 03. Causality and Lookahead Bias Audit

**Status:** PASS WITH ONE MINOR REMEDIATION (`dataIntegrityScore` in `nextgen-market-intelligence.ts` when future bars are passed in `candles`)

## 1. Component-by-Component Lookahead Audit

| Component | File | Finding | Status |
|---|---|---|---|
| `detectCausalChangePoint` | `nextgen-market-intelligence.ts` | Uses only trailing `window * 2` bars from `closedOnly` (`<= nowMs`). Zero future bars. | PASS |
| `buildNextGenMarketConditionSnapshot` | `nextgen-market-intelligence.ts` | Filters `closedOnly` (`complete !== false && closeMs <= nowMs`) before `classifyMarketRegimes` & `analyzeCausalMarketStructure`. **Defect:** passes raw `input.candles` (including `closeMs > nowMs`) to `assessMarketDataIntegrity`, causing `incompleteBars` & `dataIntegrityScore` to differ between full-array+`nowMs` vs truncated-prefix calls. | **MINOR DEFECT (Remediate)** |
| `classifyMarketRegimes` | `regime-intelligence.ts` | Uses causal `donchianEmaSeries`, `donchianAtrSeries`, `donchianAdxSeries` (all strictly recursive `0..i`). Persistence hysteresis (`minPersistenceBars = 2`) only delays transitions forward, never backwards. | PASS |
| `analyzeCausalMarketStructure` | `mtf-structure.ts` | Pivot at `p = i - rightBars` confirmed strictly at `i`. 3-bar FVG uses `[i-2, i]`. BOS/ChoCH/Sweeps compare bar `i` only against `lastConfirmedHigh`/`Low` (`confirmedAtIndex <= i`). | PASS |
| `evaluateMtfAlignment` | `mtf-structure.ts` | Compares only caller-supplied closed HTF biases. | PASS |
| `evaluateProbabilityCalibration` / `detectCalibrationDrift` | `signal-quality-engine.ts`, `nextgen-signal-portfolio-intel.ts` | Strictly separates `validationObservations` and `oosObservations` inputs. | PASS |
| `computeRollingReturnCorrelation` | `nextgen-signal-portfolio-intel.ts` | Uses trailing `window` elements of `seriesA` and `seriesB` up to end of slice (`n - w .. n`). | PASS (requires pre-aligned series) |

## 2. Prefix-Invariance & Adversarial Fixture Coverage

- Verified in `packages/core/src/nextgen-intelligence.spec.ts` (and expanded in remediation):
  - Prefix truncation (`140` bars at `nowAt110` vs `110`-bar prefix at `nowAt110`) produces identical `regime`, `trendDirection`, `volatilityState`, `momentumState`, `structureState`, `changePointWarning`.
  - Adversarial fixtures tested: insufficient bars (`25 < 100`), stale candles (`10h` stale on `1h`), MTF disagreement, variance-ratio change point (`6x` vol jump), and (in remediation) future price/volume spikes, incomplete candles, duplicate timestamps, and out-of-order candles.
