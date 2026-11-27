# 00 — Baseline and Safety Verification (Phase A)

**Date (UTC):** `2026-11-27T23:37Z`  
**Branch:** `ops/final-deployment-signoff`  
**HEAD Commit:** `839db01`  
**Untracked File Preserved:** `docs/forward-validation-and-shadow-qualification/11-comprehensive-operational-verification.md`

---

## 1. Git & Build Baseline

Recent commits on `ops/final-deployment-signoff`:
- `839db01` — Milestone 7 (worker multi-role health, `RateLimitGuard` `TRUST_PROXY`, Telegram HTML escaping, backup drill)
- `25298ae` — Milestone 6 (`latestCloseTime`, pagination, `regimeV2`, CORS)
- `c724771` — Milestone 5 (promotion gate, WF/dependence, dataset integrity)
- `53700e6` — Milestone 4 (news feed `sourceKey`s, redaction, knowledge tokenization)
- `66c9e2f` — Milestone 3 (`paper-tracker.ts` & shadow lifecycle)
- `ab95ec3` — Milestones 1 & 2 (Binance weight pacing, `provider:binance_usdm`, risk calibration)
- `b61fb6c` — Complete 13-part investigation & 7-milestone roadmap

---

## 2. Running Containers vs Repository State

| Environment | Container Creation Date | Image / Build Currency | Health Endpoint (`tradingExecution`) |
|---|---|---|---|
| **Production** (`signal-engine-*`, `:4400`) | Nov 11 – Nov 15, 2026 (Up 12d–2w) | Older than `3966ba6` (untouched) | `200 OK` (`database: ok`, `tradingExecution: false`) |
| **Staging** (`signal-engine-staging-*`, `:4401`) | Nov 17 – Nov 19, 2026 (Up 8d–10d) | **Older than `3966ba6` & `839db01`** | `200 OK` (`database: ok`, `tradingExecution: false`) |
| **Test DB** (`se-pg-test`, `:15532`) | Nov 10, 2026 (Up 2w) | `postgres:16-alpine` | Healthy |

**Confirmed Discrepancy:** Live staging containers (`signal-engine-staging-*`) were created on **2026-11-19** and have **not** been rebuilt or restarted since `3966ba6` or `839db01`. Rebuilding/restarting staging requires **Owner Authorization Checkpoint A**.

---

## 3. Safety Invariants Verified

- `tradingExecution=false` on both `:4400` and `:4401`.
- `TONUSDT` disabled (`enabled=f, available=f`, `0` candles).
- `0/6` core strategies and `0/3` event strategies enabled or approved.
- `EXP-08-FORWARD-SHADOW-V1` (`b62f70677f206c08`) and `EXP-09-HTF-A2-BFG-SHADOW-V1` (`f97254aabcaeb0b8`) hashes and configurations untouched.
- Zero production services modified.
