# 05. Manual Excursion Verification (52+ Fixtures)

**Test Suite:** `packages/core/src/evidence-reliability.spec.ts` (`Workstream B`)  
**Historical Fixtures:** `research/trade_evidence_completion/manual_verification_fixtures.json`

- Verified **52 synthetic manual fixtures** spanning `LONG` & `SHORT`, `OPEN` / `CLOSE` / `INTRABAR` entry semantics, `TIME` / `SL` / `TP` / `AMBIGUOUS_SL` exit reasons, and `15m` / `1h` / `4h` / `1d` timeframes.
- Explicitly verified `LONG` entry=100, SL=98, exit-bar low=96 -> `maeStatus: "BOUNDED"`, `maeR: null`, `maeLowerBoundR: 1`, `maeUpperBoundR: 2` (post-exit wick excluded from exact MAE).
