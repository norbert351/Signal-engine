# 06 — Quantitative Research & Source Knowledge Audit (Areas D & I)

**Files Audited:**
- **Area D:** `services/research/signal_engine_research/` (`backtest.py`, `validation.py`, `engine.py`, `strategies.py`, `hypotheses.py`, `screener.py`, `data_integrity.py`), `packages/core/src/` (`promotion-gate.ts`, `qualification-engine.ts`, `rolling-walk-forward.ts`, `dependence-analysis.ts`, `cost-model.ts`)
- **Area I:** `packages/core/src/trading-knowledge.ts`, `packages/database/src/knowledge-repository.ts`, `scripts/ingest-knowledge-pack.mjs`, `research/source-materials/knowledge-pack.json`, `docs/source-extractions/`

---

## 1. Quantitative Research (Area D)

### Verified Controls
- `chronological_split` (60/20/20), `purged_walk_forward` (`purge_bars=5, embargo_bars=5`), `run_rolling_walk_forward`, and `analyzeTradeDependence` (4h clusters, `N_eff`, cluster CI95, block bootstrap, Bonferroni multiple-testing adjustment) are implemented and pass 69/69 pytest + 6/6 TS/Python parity tests.
- `simulate` enters at next bar `open`, resolves ambiguous bars stop-first, models gap stop slippage, and applies funding directionally.
- **Actual Strategy Qualification Status:** **0/6 core strategies** and **0/3 source-derived candidates** pass all promotion gates (`minTotalTrades >= 100`, `minOosTrades >= 30`, `minOosProfitFactor >= 1.15`, `minOverallProfitFactor >= 1.0`, `maxDrawdown <= 20%`). All strategies remain `enabled=false, approved=false`.

### Defects & Gaps
| ID | Severity | Location | Finding |
|---|---|---|---|
| QR-01 | **High** | `packages/core/src/promotion-gate.ts:155-236,242-254` | `promotion-gate.ts` omits `effectiveSampleSize >= 30`, `crossSymbolConsistent`, `clusterCi95Lower > 0`, and `statisticallySignificantAfterMultipleTesting` (which exist in `qualification-engine.ts`). Also checks `sampleInsufficient` before `checks.every(c => c.passed)`, labeling failing low-sample strategies as `INSUFFICIENT_SAMPLE` instead of `FAILED`. |
| QR-02 | **High** | `services/research/signal_engine_research/validation.py:91-241` | `validate_hypothesis` computes `purgedWalkForward` (line 147) but never checks WF positive fold ratio in `failure_reasons`, and never calls `compute_dependence_stats`. `compute_dependence_stats` also omits multiple-testing & ICC fields present in TS `dependence-analysis.ts`. |
| QR-03 | **Medium** | `services/research/signal_engine_research/backtest.py:73-79`, `engine.py:4-8` | Python cost model omits `gapExtraSlippageBps` and `useLiquidityTierMultiplier` (`TIER_1`/`TIER_2`/`TIER_3`) present in `packages/core/src/cost-model.ts`. |
| QR-04 | **Medium** | `services/research/signal_engine_research/data_integrity.py:67-82,167` | `compute_dataset_version` hashes only `symbol|timeframe|len|first|last` (ignoring intermediate bars), and `validate_dataset` skips gap checks for non-crypto (`forex`/`metals`). |
| QR-05 | **Medium** | `services/research/signal_engine_research/screener.py:13-107` | Vectorized screener uses SMA ATR instead of Wilder's RMA, enters at `close[i]` instead of `open[i+1]`, and allows overlapping trades. |

---

## 2. Source Knowledge Integration (Area I)

### Verified Controls
- `research/source-materials/knowledge-pack.json` and staging DB both hold **7 sources**, **614 chunks**, **7 rules**, **627 visual assets**, and **4 conflicts**.
- `TradingKnowledgeService` returns `RAG_UNAVAILABLE` when pack is missing, `NOT_FOUND_IN_SOURCE` when lexical/score thresholds fail, and preserves signal levels read-only in `assessTechnicalSignal`.

### Defects & Gaps
| ID | Severity | Location | Finding |
|---|---|---|---|
| SK-01 | **High** | `packages/core/src/trading-knowledge.ts:476` | `assessTechnicalSignal` runs `signal.strategyKey.replace(/_/g, " ")` without replacing `-`, so hyphenated keys like `market-structure-continuation` stay a single token and fail lexical matching. |
| SK-02 | **Medium** | `scripts/ingest-knowledge-pack.mjs:6-8` | Defaults `RAW_PATH` to an ephemeral scratch path (`/home/deploy/.gemini/antigravity-cli/brain/.../knowledge_pack_raw.json`) instead of `research/source-materials/knowledge-pack.json`. |
| SK-03 | **Medium** | `packages/database/src/knowledge-repository.ts:98-277` | `upsertKnowledgePack` executes ~1,259 sequential SQL upserts and never prunes stale/deleted chunks, rules, or conflicts. |
| SK-04 | **Low** | `packages/core/src/trading-knowledge.ts:454`, `docs/source-extractions/` | `verifyGroundedCitations` regex doesn't match uppercase `sourceId`s or page ranges (`p.142-149`); 7th source (`emperorbtc-strategy-image`) lacks a standalone markdown extraction doc. |
| SK-05 | **Info** | `packages/database/src/knowledge-repository.ts` | Zero unit/integration tests for DB knowledge persistence and retrieval. |
