# 10 — Deployment and Rollback Rehearsal

**Date:** 2026-11-22

---

## 1. Isolated Candidate Rehearsal (`127.0.0.1:14402` -> `se-pg-test`)

1. **Recorded Previous Candidate:** `signal-engine-api:candidate-qual` (`sha256:640cba98caa2485a3832527f4313a4744687491368b04b5f7e5fb1516663a563`, Node `v22.23.5`).
2. **Started New Candidate:** `signal-engine-api:candidate-signoff` (`sha256:9855e43f9290aa90ea55701ff09008d56dccdf77487004e8fc8d209df9019eea`, Node `v24.22.3`).
3. **Verified Health & Dashboard:**
   - `GET /api/v1/health` -> `200` (`nodeVersion: "v24.22.3"`, `database: "ok"`, `tradingExecution: false`).
   - `GET /api/v1/system/resources` -> `200` (`process.nodeVersion: "v24.22.3"`).
   - Real Chromium `133.0.6943.16` acceptance passed all 9 views, 4 viewports, and auth checks (`401`/`401`/`200`).
4. **DB Outage Test (`127.0.0.1:15599`):** `GET /api/v1/health` returned `503` (`database: "unavailable"`).
5. **Stopped New Candidate & Restored Previous Candidate (`signal-engine-api:candidate-qual`):**
   - `GET /api/v1/health` -> `200` (`{"status":"ok","service":"signal-engine-api","database":"ok","tradingExecution":false}`).
   - `GET /api/v1/dashboard` -> `200`.
6. **Cleanup:** Stopped and removed all temporary test containers (`0` test containers left running). Production and staging containers were untouched.
