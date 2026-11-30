# Next-Generation Intelligence Programme: Compatibility & Architecture Report

**Date (UTC):** 2026-11-30  
**Repository:** `/home/deploy/Signal-engine` (`feat/crypto-signal-pipeline`, HEAD `f6be87f`)  
**Scope:** Compatibility audit, duplicate-build prevention, open-source review, integration architecture, DB review, and 10-day delivery plan prior to Modules 1–4 implementation.

---

## 1. Existing Capability Inventory (Section 3.1)

| Capability | Existing Implementation | Existing File / Service | Missing Functionality | Classification | Proposed Action |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Data integrity** | `assessMarketDataIntegrity`, `assessCrossTimeframeConsistency` | `packages/core/src/data-integrity.ts` | Integration into unified market condition snapshot | `EXISTING_COMPLETE` | Reuse directly |
| **Market regime detection** | 10-regime taxonomy, hysteresis, feature usefulness | `packages/core/src/regime-intelligence.ts`, `regime-engine-v2.ts` | Regime duration counter, change-point warning, shock flag | `EXISTING_NEEDS_EXTENSION` | Extend `regime-intelligence.ts` |
| **Trend classification** | ADX, EMA20/50 spread & slope, trend maturity | `regime-intelligence.ts`, `market-structure.ts` | Trend duration/acceleration summary in unified snapshot | `EXISTING_NEEDS_EXTENSION` | Extend via Module 1 |
| **Market structure** | Causal pivots (`rightBars`), BOS, ChoCH, sweeps, FVG | `packages/core/src/mtf-structure.ts`, `market-structure.ts` | Breakout/retest quality & invalidation distance summary | `EXISTING_NEEDS_EXTENSION` | Extend `mtf-structure.ts` |
| **Multi-timeframe analysis** | `evaluateMtfAlignment` (`15m/1h/4h/1d` disagreements) | `packages/core/src/mtf-structure.ts`, `multi-timeframe.ts` | Numeric HTF agreement score (`0..1`) in snapshot | `EXISTING_NEEDS_EXTENSION` | Extend via Module 1 |
| **Volatility analysis** | ATR, `atrPct`, `relativeAtr`, realized vol, Donchian width | `regime-intelligence.ts` | Rolling volatility percentile rank | `EXISTING_NEEDS_EXTENSION` | Add percentile to Module 1 |
| **Momentum** | RSI, StochRSI, `momentumRoc10Pct` | `regime-intelligence.ts`, `indicators.ts` | Momentum divergence & exhaustion flag | `EXISTING_NEEDS_EXTENSION` | Add to Module 1 |
| **Volume and liquidity** | `relativeVolume`, volume anomaly z-score | `data-integrity.ts`, `indicators.ts` | Volume-price disagreement flag (candle-only, no fake L2) | `EXISTING_NEEDS_EXTENSION` | Add to Module 1 |
| **Signal scoring** | 13-component frozen-weight scorer + `snapshotHash` | `packages/core/src/signal-quality-engine.ts` | Feature-usefulness / false-positive attribution diagnostics | `EXISTING_NEEDS_EXTENSION` | Extend Module 3 |
| **Probability calibration** | Brier, baseline Brier, log-loss, ECE, Wilson CI, `n>=30` guard | `packages/core/src/signal-quality-engine.ts` | Calibration drift detection across rolling windows | `EXISTING_NEEDS_EXTENSION` | Extend Module 3 |
| **Signal rejection** | 14 standardized rejection codes | `packages/core/src/signal-quality-engine.ts` | Rejection rate & filter-value attribution analytics | `EXISTING_NEEDS_EXTENSION` | Extend Module 3 |
| **Entry and exit optimization** | `analyzeEntryExecutionAndExcursion` (MFE/MAE, delay, slippage) | `packages/core/src/entry-exit-portfolio-risk.ts` | Aggregate early-exit & stop-out frequency summary | `EXISTING_NEEDS_EXTENSION` | Extend Module 3 |
| **Portfolio risk** | `evaluatePortfolioRiskAndConcentration`, `LOSO` | `packages/core/src/entry-exit-portfolio-risk.ts` | Rolling return/vol correlation matrix & regime concentration | `EXISTING_NEEDS_EXTENSION` | Extend Module 3 |
| **Correlation** | `analyzeTradeDependence` (4h clusters, ICC, DEFF) | `packages/core/src/dependence-analysis.ts` | Rolling cross-symbol return correlation helper | `PARTIALLY_IMPLEMENTED` | Add to Module 3 |
| **Strategy compatibility** | None dedicated | — | Historical strategy-to-regime compatibility & selection matrix | `MISSING` | Build in Module 2 |
| **Historical validation** | Chronological 50/25/25 splits, `20/30bps` + funding | `scripts/run_nextgen_backtests.py`, `run_signal_quality_research.py` | Regime-compatibility breakdown export | `EXISTING_NEEDS_EXTENSION` | Extend Module 2/4 |
| **Walk-forward testing** | 4-fold chronological WF + `rolling-walk-forward.ts` | `packages/core/src/rolling-walk-forward.ts` | Continuous rolling degradation monitor | `EXISTING_COMPLETE` | Reuse directly |
| **Multiple-testing correction** | Bonferroni correction (`N` variants) | `dependence-analysis.ts`, `qualification-engine.ts` | Preserved unchanged | `EXISTING_COMPLETE` | Reuse unchanged |
| **AI context & Knowledge** | `DeepSeek` + `enforceAiReadOnlyGuard` + 614 KB chunks | `packages/core/src/ai-kb-guard.ts`, `trading-knowledge.ts` | Preserved & integrated into Module 4 | `EXISTING_COMPLETE` | Reuse directly |
| **Monitoring** | `monitoring.ts` (`system_alerts`, `EXP-10` alerts) | `apps/worker/src/monitoring.ts` | Strategy degradation & calibration drift alerts (`WATCH`/`DEGRADED`/`CRITICAL`) | `EXISTING_NEEDS_EXTENSION` | Extend Module 4 |
| **Dashboard** | `dashboard.controller.ts` & `dashboard.ui.ts` | `apps/api/src/dashboard.controller.ts`, `dashboard.ui.ts` | Unified Next-Gen Intelligence tab/panel (`Market`, `Strategy`, `Signal Quality`, `Research`) | `EXISTING_NEEDS_EXTENSION` | Extend UI & API |
| **Research job scheduling** | Detached `flock` + `nice` + preflight runners | `scripts/run_signal_quality_research.py` | Standardized manifest & degradation runner | `EXISTING_COMPLETE` | Reuse directly |

---

## 2. Duplicate-Build Prevention Matrix (Section 3.2)

- **Market Regime & Structure:** `packages/core/src/regime-intelligence.ts` and `packages/core/src/mtf-structure.ts` remain the **sole authoritative** implementations. Module 1 adds a thin aggregator (`packages/core/src/nextgen-market-intelligence.ts`) that composes `data-integrity.ts`, `regime-intelligence.ts`, and `mtf-structure.ts` without duplicating indicators or regime logic.
- **Signal Scoring, Calibration & Rejection:** `packages/core/src/signal-quality-engine.ts` remains **solely authoritative** for the 13-component score, Brier/ECE calibration, and 14 rejection codes. Module 3 extends it rather than creating a second scorer.
- **Portfolio Risk & Outcomes:** `packages/core/src/entry-exit-portfolio-risk.ts` and `packages/core/src/dependence-analysis.ts` remain **solely authoritative**.
- **Qualification Gates:** `packages/core/src/qualification-engine.ts` remains **unchanged and authoritative**.

---

## 3. Open-Source Compatibility & Licensing Review (Section 3.3)

Host VPS constraints (`4` vCPU, `7.8 GiB` RAM, `CPU PSI avg60 = 51–61%`, `3.2 GiB` available RAM) strongly favor zero-bloat deterministic TypeScript + existing Python stdlib / `services/research/.venv`.

| Project | Latest / License | Decision | Rationale |
| :--- | :--- | :--- | :--- |
| **NumPy** (`numpy/numpy`) | `>=2.1` / BSD-3 | **ALREADY_COVERED** | Already pinned in `services/research/requirements.txt`; not needed in host scripts. |
| **Pandas** (`pandas-dev/pandas`) | `>=2.2` / BSD-3 | **ALREADY_COVERED** | Already pinned in `services/research/requirements.txt`. |
| **SciPy** (`scipy/scipy`) | BSD-3 | **EVALUATE_LATER** | Existing TS/Python normal CDF, z-test, Wilson CI, and bootstrap already cover current tests without adding ~150 MB wheel footprint. |
| **Polars** (`pola-rs/polars`) | MIT | **REJECT** | Redundant with TS + existing Python pipeline; extra memory/dependency footprint. |
| **Pandera** (`unionai-oss/pandera`) | MIT | **ALREADY_COVERED** | Superseded by `data-integrity.ts` and `verify_nextgen_data_quality.py`. |
| **Scikit-learn** (`scikit-learn/scikit-learn`) | BSD-3 | **EVALUATE_LATER** | Sigmoid/isotonic calibration only safe after `n >= 100` OOS samples; current `1d` OOS has `15–33` samples (`INSUFFICIENT CALIBRATION EVIDENCE`). |
| **ruptures** (`deepcharles/ruptures`) | BSD-2 | **REJECT** (for runtime) | Causal CUSUM / variance-ratio change-point detection implemented directly in TS (`0` dependencies, guaranteed zero lookahead). |
| **hmmlearn** (`hmmlearn/hmmlearn`) | BSD-3 | **REJECT** | Historical limited-maintenance risk, non-deterministic EM, and lookahead/overfitting hazard vs deterministic 10-regime engine. |
| **vectorbt** (`polakowo/vectorbt`) | Apache-2.0 (legacy OSS) / Commercial Pro | **REJECT** | Licensing split (Pro restrictions) and redundant with Signal Engine's conservative `1m`/daily backtester. |
| **Freqtrade** (`freqtrade/freqtrade`) | GPLv3 | **REJECT** | GPLv3 copyleft + live execution bot architecture violates read-only `tradingExecution=false` boundary. |
| **NautilusTrader** (`nautechsystems/nautilus_trader`) | LGPL-3.0 | **REJECT** | Heavy Rust/Python event-driven execution framework; violates no-framework-migration rule. |

**Packages to Install:** **NONE (`0` new dependencies)**.

---

## 4. Integration Architecture & Database Review (Sections 3.4 & 3.5)

- **Flow:** `Binance Public Market Data -> Existing Data Pipeline -> data-integrity.ts -> Module 1 (Market Intelligence) -> Module 2 (Strategy Intelligence) -> Existing Strategy Engine -> Module 3 (Signal Quality & Risk) -> Existing Qualification Gates -> Module 4 (Continuous Validation & Drift) -> Existing API & dashboard.ui.ts`.
- **Database Review:** Existing `market_candles`, `market_intelligence_snapshots`, `research_experiments`, `research_forward_experiments`, `research_forward_signals`, `research_forward_daily_snapshots`, and `system_alerts` already cover persistence. **No new DB migration is required**, eliminating migration/rollback risk on staging.

---

## 5. 5–10 Day Delivery Plan (Section 3.6)

| Target Window | Scope | Verification |
| :--- | :--- | :--- |
| Day 1 | Compatibility report, duplicate-prevention audit, dependency register | Report + JSON committed |
| Days 2–3 | **Module 1:** Unified `MarketIntelligenceSnapshot` extension (causal CUSUM change-point, vol percentile, momentum exhaustion, volume-price disagreement, HTF agreement) | Unit, causality & lookahead tests |
| Days 3–5 | **Module 2:** Evidence-based `StrategyCompatibility` engine across regimes + `INSUFFICIENT_EVIDENCE` guard | Reproducibility & sample-sufficiency tests |
| Days 5–7 | **Module 3:** Rolling correlation, calibration drift, feature-usefulness diagnostics, rejection attribution, advisory `SignalIntelligence` | Calibration, drift, concentration & parity tests |
| Days 7–9 | **Module 4 & Dashboard:** Continuous degradation detector (`INSUFFICIENT`/`WATCH`/`DEGRADED`/`CRITICAL`), automated research manifest, `dashboard.controller.ts` + `dashboard.ui.ts` integration | API, UI, security & full regression suite |
| Day 10 | Final acceptance audit, protected-state verification, owner checkpoint | `10-final-acceptance-report.md` + `final_acceptance.json` |
