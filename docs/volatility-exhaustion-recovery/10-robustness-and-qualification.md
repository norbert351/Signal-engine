# 10 — Robustness and Statistical Qualification

**Authoritative Engine:** `evaluateQualificationMaturity` ([qualification-engine.ts](file:///home/deploy/Signal-engine/packages/core/src/qualification-engine.ts))  
**Multiple-Testing Correction:** `15` total family-wise experiments (`6` original + `9` recovery treatments) -> Bonferroni $\alpha = 0.003333$.

---

## 1. Qualification Gate Audit

| Experiment | `qualification-engine` Output | `maxDD <= 20%` | `WF >= 50%` | Untouched Test `PF >= 1.15` | Cluster 95% CI > 0 | Multiple-Testing Sig. | Honest Research Status |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `EXP-00-BASELINE` | `RESEARCH_CANDIDATE` | `27.58%` (Fail) | `5/7` (Pass) | `1.2327` (Pass) | `[-0.155, +0.326]` (Fail) | `false` | `RESEARCH_CANDIDATE` |
| `EXP-02A-CLUSTER-CAP-1` | `INSUFFICIENT_SAMPLE` (`79 < 100`) | `14.92%` (Pass) | `4/7` (Pass) | `1.0185` (Fail) | `[-0.174, +0.355]` (Fail) | `false` | `INSUFFICIENT_SAMPLE` |
| `EXP-02B-CLUSTER-CAP-2` | `QUALIFIED_FOR_REVIEW` | `19.44%` (Pass) | `4/7` (Pass) | `1.0226` (Fail) | `[-0.199, +0.303]` (Fail) | `false` | **`RESEARCH_CANDIDATE`** |
| `EXP-03B-CLUSTER-BUDGET-15R` | `QUALIFIED_FOR_REVIEW` | `17.19%` (Pass) | `4/7` (Pass) | `1.0226` (Fail) | `[-0.199, +0.303]` (Fail) | `false` | **`RESEARCH_CANDIDATE`** |
| `EXP-04-SEQ-COOLDOWN-4H` | `INSUFFICIENT_SAMPLE` (`76 < 100`) | `15.81%` (Pass) | `4/7` (Pass) | `0.9633` (Fail) | `[-0.195, +0.345]` (Fail) | `false` | `INSUFFICIENT_SAMPLE` |
| `EXP-05-VOL-SIZING` | `RESEARCH_CANDIDATE` | `24.89%` (Fail) | `5/7` (Pass) | `1.2327` (Pass) | `[-0.155, +0.326]` (Fail) | `false` | `RESEARCH_CANDIDATE` |
| `EXP-06-CORR-EXPOSURE` | `RESEARCH_CANDIDATE` | `22.04%` (Fail) | `5/7` (Pass) | `1.2327` (Pass) | `[-0.155, +0.326]` (Fail) | `false` | `RESEARCH_CANDIDATE` |
| `EXP-08-COMBINED` | `QUALIFIED_FOR_REVIEW` | `15.93%` (Pass) | `4/7` (Pass) | `1.0226` (Fail) | `[-0.199, +0.303]` (Fail) | `false` | **`RESEARCH_CANDIDATE`** |

---

## 2. Why `EXP-08-COMBINED` Is Held at `RESEARCH_CANDIDATE` (Not Promoted)
1. **Confidence Intervals Span Zero:** Both `clusterCi95` (`[-0.1991, +0.3026]`) and `blockBootstrapCi95` (`[-0.1864, +0.4498]`) cross zero; `statisticallySignificantAfterMultipleTesting = false`.
2. **Untouched Final Test Partition (`2026-08-22`..`2026-11-20`):** Only `29` trades (`< 30`) and `PF = 1.0226` (`< 1.15`), showing that the `70/30` OOS PF (`1.6095`) depended heavily on the `2026-05`..`2026-08` validation window (`PF 2.4193`).
3. **No Forward Shadow Evidence:** `forwardShadowCompletedCount = 0`.
