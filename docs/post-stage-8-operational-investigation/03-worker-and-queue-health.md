# 03 — Worker and Queue Health Investigation

**Date (UTC):** `2026-11-28T05:55Z`  
**Target:** Staging Redis (`signal-engine-staging-redis`) & Staging Workers (`signal-engine-staging-worker-*`)

---

## 1. Worker Role Health (`system_health` & `docker inspect`)

| Worker Role | Status | Heartbeat (`UTC`) | Idle (`s`) | Last Job / Duration | Active / Consec. Failures | Container Mem / Restarts |
|---|---|---|---|---|---|---|
| `worker:backtests` | `ok` | `05:55:12.636` | `12` | `backtests` (`80ms`) | `0` / `0` | `70.45 MiB` / `0` |
| `worker:ingestion` | `ok` | `05:55:20.943` | `5` | `backfill-requests` (`22ms`) | `0` / `0` | `72.64 MiB` / `0` |
| `worker:monitor` | `ok` | `05:55:19.814` | `13` | `monitor` (`6517ms`) | `0` / `0` | `49.45 MiB` / `0` |
| `worker:notifications` | `ok` | `05:55:20.134` | `0` | `deliver` (`0ms`) | `0` / `0` | `65.71 MiB` / `0` |
| `worker:paper` | `ok` | `05:55:06.846` | `7` | `paper` (`44ms`) | `0` / `0` | `69.96 MiB` / `0` |
| `worker:scanner` | `ok` | `05:55:19.358` | `8` | `evaluate` (`11103ms`) | `0` / `0` | `57.84 MiB` / `0` |

All 6 workers started at `2026-11-27T23:49:41Z`–`23:50:00Z` (~6h uptime), have `redisReady: true`, `stalled: false`, and `lastError: null`.

---

## 2. BullMQ Queue Depth (`signal-engine-staging-redis`)

| Queue | Wait | Active | Delayed | Failed | Completed |
|---|---|---|---|---|---|
| `bull:backtests` | 0 | 0 | 1 | 0 | 100 |
| `bull:market-ingestion` | 0 | 0 | 3 | 0 | 100 |
| `bull:market-scan` | 0 | 0 | 1 | 0 | 100 |
| `bull:monitoring` | 0 | 0 | 1 | 0 | 100 |
| `bull:news-ingestion` | 0 | 0 | 1 | 0 | 100 |
| `bull:notification-delivery` | 0 | 0 | 1 | 0 | 100 |
| `bull:paper-tracking` | 0 | 0 | 1 | 0 | 100 |
| `bull:shadow-evaluation` | 0 | 0 | 1 | 0 | 75 |
| Intelligence & Event Queues (8 queues) | 0 | 0 | 0 | 0 | 0 |

- **Queue Progression:** Healthy. Zero waiting/backlog, zero failed jobs, zero stalled jobs.
- **Transient CPU Bursts:** At 1-minute tick boundaries, workers briefly spike CPU (`20–51%`) while running `evaluate` (`~11.1s`) and `monitor` (`~6.5s`), contributing to host CPU PSI spikes without starving queues.

---

## 3. `WORKER_ROLE=all` & Intelligence Worker Opt-In

Per [apps/worker/src/intelligence-worker.ts](file:///home/deploy/Signal-engine/apps/worker/src/intelligence-worker.ts#L495-L511):
- `resolveIntelligenceWorkerConfig()` disables the intelligence worker by default (`reason: "disabled_by_default"`), even when `WORKER_ROLE=all`.
- It only activates when `ENABLE_INTELLIGENCE_WORKER=true` or `WORKER_ROLE=intelligence`.
- In staging, `ENABLE_INTELLIGENCE_WORKER` is unset and each container runs a dedicated `WORKER_ROLE`, matching the intended opt-in isolation.
