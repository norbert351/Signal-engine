# 06 — Forward Outcome Simulation and Reconciliation

**Implementation:** `resolveForwardOutcomeV3()` in [forward-shadow-engine.ts](file:///home/deploy/Signal-engine/packages/core/src/forward-shadow-engine.ts)

---

## 1. Authoritative `outcome-v3` Integration
- Delegates **100%** of outcome resolution to `simulateTradeOutcome()` (`outcome-v3`) using actual subsequent finalized `1h` candles (and `15m` LTF candles when available).
- Preserves conservative stop-first / gap-fill handling, `cost-v2-20bps` primary cost model (`30 bps` & `tiered` sensitivity), `24`-bar time stop, `MAE`/`MFE`, and explicit `AMBIGUOUS` / `PENDING_OUTCOME` states.
- **Idempotency & Reconciliation:** `signal_key` unique constraint (`onConflictDoNothing`) prevents duplicate signals; immutable `entry_price`, `stop_loss_price`, and `target_price` prevent retroactive level tampering; ambiguous outcomes are never converted into wins or losses.
