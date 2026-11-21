# 09 — Crash-Cluster Stress Tests

**Engine:** `outcome-v3` with conservative intrabar collision & gap handling (`REALISTIC_OPEN` / `CONSERVATIVE_STOP_FIRST`) and `COST_MODELS["cost-v4-50bps"]`.

---

## Stress Scenario Evaluation

| Stress Dimension | Baseline (`EXP-00`) | Combined (`EXP-08`) | Assessment |
| --- | ---: | ---: | --- |
| Severe Execution Stress (`cost-v4-50bps`, `10 bps` fee/side + `10 bps` spread + `10 bps` slip/side + `10 bps` gap slip) | PF `0.8230`, DD `35.50%`, Ret `-18.76%` | PF `0.8153`, DD **`22.72%`**, Ret `-10.53%` | Edge breaks above `30–40 bps`; `EXP-08` cuts stress DD by `12.78` pp. |
| Synchronous Multi-Altcoin & BTC-Led Crash (`5` signals in `1h`) | `5` positions open (`5.00R` cluster risk) | Capped at `2` positions / `1.50R` cluster budget | Eliminates `5R` simultaneous crash-leg wipeouts. |
| Correlated Loss Clustering (`16 EXTREME`, `22 HIGH` clusters) | Max DD `27.58%` | Max DD `15.93%` (`193` signals rejected) | Drawdown controlled under `20%` even in `HIGH`/`EXTREME` waves. |
| Single-Instrument Concentration | `11/19` positive symbols, max share `27.72%` | `11/19` positive symbols | No single-instrument dependency. |
| Late Cluster Detection / Delayed Entry (`EXP-04` 4h spacing) | N/A | `76` trades, untouched `TestPF 0.9633` | Delayed entry destroys edge; cluster cap must act at entry time without delaying valid 1st/2nd entries. |

**Conclusion:** `EXP-08-COMBINED` substantially improves tail-risk resilience (`22.72%` vs `35.50%` DD under `50 bps` stress; `15.93%` vs `27.58%` DD at `20 bps`), though the strategy remains sensitive to extreme execution costs (`> 30 bps`).
