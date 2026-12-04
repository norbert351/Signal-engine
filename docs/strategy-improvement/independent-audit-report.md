# Signal Engine — Independent Code & Statistical Audit Report

**Date (UTC):** `2026-12-04`
**Branch:** `research/strategy-improvement-and-evidence`
**Audit Verdict:** **0 Critical, 0 High** (2 Medium resolved/clarified in docs, 1 Low documented).

---

## 1. Findings & Disposition

### Medium
1. **Cluster Bootstrap PRNG Precision (`scripts/run_strategy_improvement_research.py` -> `rb.cluster_dependence_and_ci`):**
   - `rb.cluster_dependence_and_ci` uses `random.Random(42)` (MT19937, 400 iterations) rather than `evidence_reliability.py`'s `Pcg32`.
   - **Disposition:** Clarified in `strategy-diagnostic-report.md`; does not alter the `0/15` qualified verdict, and any future candidate passing initial gates must undergo canonical `PCG32-XSH-RR` (2,000-iteration) reproduction.
2. **Gate-Count Precision (11 Runner Gates vs 14 `evaluateQualificationMaturity` Gates):**
   - `run_strategy_improvement_research.py` evaluates 11 quantitative gates (`overallPf30>=1.0`, `trainValExp>0`, and `parameterStable` are evaluated separately / in `evaluateQualificationMaturity`).
   - **Disposition:** Clarified in `strategy-diagnostic-report.md`; all 15 variants fail under the 11 gates as well (`0/15` qualified).

### Low
1. **Optional Metadata Fields on `selectActionableSignal` Candidates:**
   - `evidenceComplete`, `evidenceStale`, `configHash`, and `expectedConfigHash` are optional for backwards compatibility; `resolveAuthoritativeQualificationStatus` still fails closed because `FROZEN_STRATEGY_ELIGIBILITY_REGISTRY` contains `0` `QUALIFIED` entries.

---

## 2. Verified Clean Controls

- `FROZEN_STRATEGY_ELIGIBILITY_REGISTRY` (`37` entries, `0` `QUALIFIED`) fails closed on unknown, empty, prototype-key, and unrecognized IDs.
- All `15` evaluated configurations passed causal `prefixInvarianceExactMatch = true` and `autoApproveAllowed = false`.
- `EXP-08` (`b62f70677f206c08`), `EXP-09` (`f97254aabcaeb0b8`), and `EXP-10` (`6c454019d7daddf2`) remain `RUNNING` untouched; `bot_runtime_state.telegram_signal_delivery.paused = t`; `TELEGRAM_DELIVERY_ENABLED` is unset.
- `EXP-10` cron permission defect (`scripts/run_exp10_forward_shadow_cron.sh` missing `+x`) was accurately reported without unauthorized script modification or backfill.
