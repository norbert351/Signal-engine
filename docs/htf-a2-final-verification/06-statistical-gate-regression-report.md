# 06 — Statistical Gate Regression Report

Verified all 8 required cases (`A`–`H`) in `packages/core/src/promotion-gate.spec.ts` and `packages/core/src/robustness-validation.spec.ts`:
- **Case A (`clusterCi95Lower > 0` + all gates pass):** `QUALIFIED_FOR_REVIEW` (`autoApproveAllowed = false`).
- **Case B (`clusterCi95Lower === 0`):** `INCONCLUSIVE`.
- **Case C (`clusterCi95Lower < 0`, e.g. `-0.0583`):** `INCONCLUSIVE` (`clusterCi95Lower (-0.0583 <= 0)`).
- **Case D (`statisticallySignificantAfterMultipleTesting === false`):** `INCONCLUSIVE` (`multipleTestingNotSignificant`).
- **Case E (`parameterStable === false`):** `FAILED` (`isolatedParameterPeak`).
- **Case F (missing `clusterCi95Lower` / `statisticallySignificantAfterMultipleTesting`):** `INCONCLUSIVE` (`missingClusterCi95`, `missingMultipleTestingEvidence`).
- **Case G (strong PF/DD but insufficient statistical confidence):** `INCONCLUSIVE`.
- **Case H (strong strategy with `maxDrawdownPct = 23.23% > 20%`):** `RESEARCH_CANDIDATE`.
