# Owner Approval Packages — Index

**Date (UTC):** `2026-12-02`
**Strategies `READY FOR OWNER REVIEW`:** **0**
**Strategies `APPROVED_FOR_TELEGRAM`:** **0**

| Candidate | Registry Status | Recommendation | Blocking Gate(s) | Package |
|---|---|---|---|---|
| `SQ-SWING-4H-DAILY-PULLBACK-V1` | `RESEARCH_RETAINED` | `CONTINUE RESEARCH` | Bonferroni `p=0.027153 > 0.00625`; `30bps MaxDD = 20.51%` | [SQ-SWING-4H-DAILY-PULLBACK-V1.md](SQ-SWING-4H-DAILY-PULLBACK-V1.md) |
| `NX-SWING-1D-DONCHIAN-TREND-V1` (`EXP-10`) | `SHADOW_ONLY` | `CONTINUE RESEARCH` | `clusterCi95 = [-0.0183, +0.5986]`; `bonfP = 0.463576 > 0.004167`; `1/30` shadow days | [NX-SWING-1D-DONCHIAN-TREND-V1.md](NX-SWING-1D-DONCHIAN-TREND-V1.md) |
| All other 32 strategies | `RESEARCH_RETAINED` / `INSUFFICIENT_EVIDENCE` / `RETIRED` | `CONTINUE RESEARCH` (insufficient) or `REJECT` | OOS PF `< 1.15`, negative OOS, `totalTrades < 100`, or `oosTrades < 30` | See [strategy-qualification-report.md](../strategy-qualification-report.md) |
