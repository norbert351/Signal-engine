# 02 — Resource Health Report

Inspected at `2026-11-21T21:24:17Z` (`22:24:17 CET`):
- **RAM:** `7.8 GiB` total, `4.7 GiB` used, `1.8 GiB` free, **`3.1 GiB` available**.
- **Swap:** `4.0 GiB` total, `4.0 GiB` used, `3.0 MiB` free.
- **Swap Activity (`vmstat 1 3`):** `si = 0–3 KB/s`, `so = 0–6 KB/s`, CPU idle `81%–94%` — **no active swap thrashing**; swap usage reflects inactive pages from long-running containers.
- **OOM Events (`dmesg`):** None observed.
- **Disk (`/`):** `96G` total, `69G` used (`72%`), `28G` available.
- **Staging Containers:** All 10 `signal-engine-staging-*` containers `Up 2–4 days (healthy)`.
- **Cron Preflight Thresholds:** `EXP-09` checks `MemAvailable >= 512 MB` (`3,100 MB` available -> safe to run). Note that `EXP-08`'s untouched wrapper checks `free_swap >= 128 MB` (`3.0 MB` free -> `EXP-08` may skip cycles until inactive swap is freed or host is rebooted, which we leave untouched per isolation policy).
