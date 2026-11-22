# 12 — Final Production Deployment Sign-Off

**Branch:** `ops/final-deployment-signoff` (from `84a05d5`)  
**Commits:** `0d234ec`, `c06da48`, `0b3c06f` (+ sign-off reports)  
**Lockfile SHA-256:** `ee2482f63b4a6c74adcbd32bb0a8ce5aa404404eefbf92c98c7c5284b9eb9e09`  
**Date:** 2026-11-22

---

## 1. Summary of Completed Priorities

1. **Node.js 24 Standardization:** Resolved the Node 22 vs Node 24 discrepancy across `package.json`, `.nvmrc`, `.node-version`, `Dockerfile.api`, `Dockerfile.worker`, `.github/workflows/ci.yml`, `docs/development.md`, and API health/resource diagnostics. Built and verified `signal-engine-api:candidate-signoff` (`sha256:9855e43f9290aa90ea55701ff09008d56dccdf77487004e8fc8d209df9019eea`, `617MB`) and `signal-engine-worker:candidate-signoff` (`sha256:5227b3df16effb506b42937af5e7b03bcbe941309bd550fdea60401447bb94de`, `616MB`), both running `Node v24.22.3`.
2. **Real-Browser Dashboard Acceptance:** Executed headless Chromium `133.0.6943.16` against the isolated Node 24 candidate on `127.0.0.1:14402`. Verified all 9 views, all 4 viewports (`1440×900`, `1366×768`, `768×1024`, `390×844`) with zero horizontal overflow, auth (`401`/`401`/`200`), zero secret leaks, and zero page/5xx errors. Fixed responsive table wrapping and invalid-token UI feedback in `apps/api/src/dashboard.ui.ts`.
3. **EXP-08 Resource Patch Review & Activation Prep:** Independently verified `evaluateResourcePreflight` (`6/6` unit tests + live host `EXECUTE` check), verified `exp08-preflight.patch` leaves cron/hash/start-time unchanged, and prepared `scripts/activate-exp08-preflight.sh` (gated by `OWNER_AUTHORIZED=yes`). Patch remains **INACTIVE** pending explicit owner authorization.
4. **Safety & Experiment Integrity:** `tradingExecution=false`, `autoApproveAllowed=false`, `0/6` strategies enabled/approved, `TONUSDT` disabled, `EXP-08-FORWARD-SHADOW-V1` (`b62f70677f206c08`) and `EXP-09-HTF-A2-BFG-SHADOW-V1` (`f97254aabcaeb0b8`) untouched.

## 2. Final Verdict

**READY FOR PRODUCTION DEPLOYMENT REVIEW**

*(With two operational notes for the owner: (a) `scripts/activate-exp08-preflight.sh` remains inactive until explicit `OWNER_AUTHORIZED=yes` approval, and (b) Forex/metals remain unavailable until live Twelve Data candles are ingested. No production deployment was performed.)*
