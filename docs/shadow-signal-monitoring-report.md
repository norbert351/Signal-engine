# Shadow Signal Monitoring Report (Stage 10)

**Date:** 2026-11-20  
**Module:** [shadow-tracker.ts](file:///home/deploy/Signal-engine/packages/core/src/shadow-tracker.ts) | **Job:** `full-signal-val-v1`

---

## 1. Shadow Monitoring Summary

- **Total Resolved Shadow Evaluations (`19` Crypto Symbols):** `3,370` (`1,274` OOS).
- **Published Live Signals (`eligiblePublished`):** `0` (all strategies are `enabled=false, approved=false`).
- **Unresolved Signal Handling:** `trackShadowSignalOutcome()` keeps open evaluations in `PENDING` (`resolved: false`, `netReturnPct: null`), excluding them from completed statistics.
- **Read-Only Visibility:** Exposed via `GET /api/v1/intelligence/shadow-evaluations`.
