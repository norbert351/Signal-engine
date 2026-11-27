# 10 — Dependency and Priority Matrix

## 1. Priority Order

1. **Data Correctness (Milestone 1)** — Accurate candles, rate-limit safety, precision, and health reporting.
2. **Signal Correctness (Milestone 2)** — Real data quality checks, risk cost calibration, R:R epsilon, deduplication, conflict detection.
3. **Outcome Correctness (Milestone 3)** — Accurate expiry, gap fills, LTF collision & partial-exit resolution, clean `AMBIGUOUS_INTRABAR`.
4. **Research Validity (Milestone 5)** — Strict promotion gates, dependence/WF enforcement, Python cost & integrity parity.
5. **Contextual Intelligence (Milestone 4)** — Credibility `sourceKey` alignment, full news feed coverage, AI audit redaction, knowledge retrieval.
6. **Security & Operational Reliability (Milestone 7)** — Worker heartbeat accuracy, queue failure alerting, `RateLimitGuard`, CORS, backup drill.
7. **User Experience (Milestone 6)** — Dashboard field fixes, filters, View 10 browser acceptance, OpenAPI completeness.

---

## 2. Dependency Graph

```text
Milestone 1 (Market Data & Infra)
   ├──▶ Milestone 2 (Signal Engine & MTF)
   │       └──▶ Milestone 3 (Outcome & Paper Tracking)
   │               ├──▶ Milestone 5 (Quant Research & Qualification)
   │               └──▶ Milestone 4 (AI, News & Knowledge)
   │                       └──▶ Milestone 6 (Dashboard, Alerts & UX)
   └────────────────────────────────────┴──▶ Milestone 7 (Integrated Ops, Security & Readiness)
```

---

## 3. Execution Matrix

| Defect ID | Area | Severity | Milestone |
|---|---|---|---|
| MD-01, MD-02, MD-03, MD-04, MD-05, MD-06, MD-07 | Market Data | High / Medium | **Milestone 1** |
| SG-01, SG-02, SG-03, SG-04, SG-05, SG-06 | Signal Engine | High / Medium | **Milestone 2** |
| OT-01, OT-02, OT-03, OT-04, OT-05, OT-06, OT-07, OT-08 | Outcome Tracking | Critical / High | **Milestone 3** |
| AN-01, AN-02, AN-03, AN-04, AN-05, SK-01, SK-02 | AI, News & Knowledge | High / Medium | **Milestone 4** |
| QR-01, QR-02, QR-03, QR-04 | Quant Research | High / Medium | **Milestone 5** |
| DA-01, DA-02, DA-03, DA-04, DA-05, DA-07 | Dashboard & API | High / Medium | **Milestone 6** |
| WK-01, WK-02, WK-03, WK-05, SE-01, SE-02, SE-03, SE-04, SE-05 | Workers, Security & Ops | Critical / High | **Milestone 7** |
