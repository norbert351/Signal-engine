# Signal Engine — OPS Alert Runbooks

Every OPS alert is emitted with a `dedupeKey` into `system_alerts` and `notification_deliveries` (`[OPS ALERT]`), and automatically emits `[OPS RECOVERED]` when cleared.

| Alert Key | Trigger Threshold | Immediate Automated Action | Operator Action |
|---|---|---|---|
| `ops:stale_market_data` | `staleSymbolCount > 0` (> 2 candle periods) | Signal generation auto-paused (`bot_runtime_state.paused=true`) | Check `worker-ingestion` logs, Binance connectivity, and `/api/v1/dashboard/market-health`. |
| `ops:worker_heartbeat_missing` | Worker heartbeat stale/missing | Marked degraded in `/api/v1/system/health` | `docker inspect <worker>`, check logs & Redis connectivity, restart worker if stuck. |
| `ops:queue_backlog_or_stalled` | `wait > 25` or `stalled > 0` | Alert raised | Inspect BullMQ queue depth in Redis; check worker CPU/DB lock contention. |
| `ops:repeated_job_failures` | `failed >= 3` | Alert raised | Inspect failed job error in BullMQ / worker logs; fix root cause before retry. |
| `ops:binance_errors_429` | `binanceErrorCount >= 3` | Rate-limit backoff | Verify `INGESTION_REQUEST_DELAY_MS` and ensure no duplicate ingestion workers are running. |
| `ops:infra_down` | `dbHealthy=false` or `redisHealthy=false` | Health `error` | Check `postgres`/`redis` container status and disk space; restart if needed. |
| `ops:disk_high` | `diskUsedPct > 80%` | Alert raised | Prune old Docker build cache (`docker builder prune`) or rotate backups; never delete live volumes. |
| `ops:cpu_psi_high` | `cpuPsiAvg60 > 80%` | Alert raised | Pause non-essential research jobs; check `docker stats` for runaway containers. |
| `ops:memory_pressure` | `memPsiAvg10 > 10%` | Heavy research jobs aborted | Immediately stop any running soak/backfill; inspect `free -m` and `vmstat 1 3`. |
| `ops:outbox_dead_letters` | `deadLetterCount > 0` | Alert raised | Inspect `notification_dead_letters` table; fix invalid chat ID or bot token, then replay if safe. |
| `ops:ai_cost_cap_reached` | `todaySpendUsd >= AI_DAILY_COST_CAP_USD` | Falls back to deterministic text | Verify `ai_usage_records` for today UTC; deterministic signals continue unaffected. |
