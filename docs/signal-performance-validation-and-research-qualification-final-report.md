# Signal Performance Validation & Strategy Research Qualification — Final Report

**Date:** 2026-11-20  
**Branch:** `feat/signal-performance-validation` (branched from `feat/continuous-shadow-validation` at `b6f0e8c7be5ebab158f49df45306b75545989c29`)

---

## 1. Executive Summary
Completed Stage 0–14 shadow evidence audit, semantic lifecycle reconciliation, full 6-strategy historical performance validation with `15m` LTF intrabar resolution and `AMBIGUOUS_INTRABAR` separation, cost sensitivity (`10/20/30 bps`), controlled intelligence ablation (`A–H`), 4-fold walk-forward, 30% OOS, bootstrap 95% CIs, and formal research qualification. **Zero strategies (`0/6`) passed all mandatory promotion gates; all strategies remain disabled and unapproved.**

## 2. Shadow Evidence Audit & Reconciliation (Stage 0)
- Audited in [shadow-evidence-audit.md](file:///home/deploy/Signal-engine/docs/shadow-evidence-audit.md), [shadow-evaluation-reconciliation-report.md](file:///home/deploy/Signal-engine/docs/shadow-evaluation-reconciliation-report.md), and [shadow-record-classification-report.md](file:///home/deploy/Signal-engine/docs/shadow-record-classification-report.md).
- `reconcileShadowEvaluations()` passed on all `37` staging records (`discrepancies: []`).
- Identified and fixed a semantic classification bug in [scanner.ts](file:///home/deploy/Signal-engine/apps/worker/src/scanner.ts): `21` quantitatively/data-rejected records in `signal_engine_staging` were auditably transitioned `ACTIVE -> CANCELLED` (`outcome_status = 'INVALIDATED'`), leaving `16` valid hypothetical shadow candidates (`ACTIVE / PENDING`) for forward observation.

## 3. Six-Strategy Validation, Cost Sensitivity & Qualification
- Frozen dataset: `full_crypto_19_dataset.json` (`81,719` candles, `19` crypto symbols, `SHA-256 bb96721fc06e6b51cd21da3c08ecaffd69cf6edac9b742efb1a6341b65719d45`).
- Full results in [six-strategy-performance-review.md](file:///home/deploy/Signal-engine/docs/six-strategy-performance-review.md) and [strategy-research-qualification-matrix.md](file:///home/deploy/Signal-engine/docs/strategy-research-qualification-matrix.md):
  - **`market-structure-continuation`:** `RESEARCH_CANDIDATE` (`5,825t`, `0` ambiguous, `PF 1.2751` @ `10 bps`, `1.1750` @ `20 bps`, `1.0843` @ `30 bps`, `OOS PF 2.3833`, 95% CI `[+0.1182R, +0.1913R]`, `14/19` symbols+, `WF 2/4`, **FAILED `maxDrawdown <= 20%`** at `99.89%` uncapped / `37.16%` capped-3).
  - **`ema-trend-pullback`:** `RESEARCH_CANDIDATE` (`4,787t`, `6` ambiguous, `PF 1.0506` @ `10 bps`, `0.9639` @ `20 bps`, `OOS PF 1.8752`, CI `[-0.0061R, +0.0716R]`, **FAILED `maxDrawdown`**).
  - **`range-breakout-retest` (`PF 0.9932`), `support-resistance-rejection` (`PF 0.9579`), `trend-reversal-momentum` (`PF 0.6955`):** **`FAILED`**.
  - **`volatility-expansion-breakout` (`43t`):** **`INSUFFICIENT_SAMPLE`**.

## 4. Controlled Intelligence Ablation (`A–H`)
- Documented in [market-intelligence-signal-ablation-study.md](file:///home/deploy/Signal-engine/docs/market-intelligence-signal-ablation-study.md):
  - `B_regime_context` (`PF 1.0560`), `D_structural_confirmed` (`PF 1.0973`), and `F_cross_market_aligned` (`PF 1.1021`) improved expectancy over `A_baseline` (`PF 1.0175`).
  - `C_mtf_aligned` (`PF 1.0059`) and `E_volatility_suitable` (`PF 1.0026`) did not improve expectancy.

## 5. Test Results
- `pnpm typecheck`, `pnpm build`, `pnpm test --concurrency=2`: executed after final edits (see output).
- `services/research pytest -q`: `59 passed` (verified against mounted `/repo`).

## 6. Status Separation & Safety Verification
- **Status:** `IMPLEMENTED`, `TESTED`, `HISTORICALLY_VALIDATED` (`0/6` passed), `SHADOW_OBSERVED` (`16` active + `21` cancelled in staging). **Zero** strategies `QUALIFIED_FOR_REVIEW` or `APPROVED`.
- **Safety:** `tradingExecution=false`, `6` strategies (`0` enabled, `0` approved), `TONUSDT` `enabled=false, available=false`, `twelve_data` `0` credits spent, `main` untouched, no production changes or Telegram messages sent.
