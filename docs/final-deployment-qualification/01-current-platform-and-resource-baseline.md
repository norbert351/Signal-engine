# 01 — Current Platform and Resource Baseline

**Branch:** `ops/final-deployment-qualification` (branched from `0bbc9fc`)  
**Node / pnpm:** `v22.23.2` / `10.20.0`  
**Lockfile SHA-256 (`pnpm-lock.yaml`):** `ee2482f63b4a6c74adcbd32bb0a8ce5aa404404eefbf92c98c7c5284b9eb9e09`

## 1. Fresh VPS Resource Baseline
- **Physical RAM (`free -h`)**: `7.8 GiB` total, `4.5 GiB` used, `617 MiB` free, `3.4 GiB` buff/cache, **`3.2 GiB` available**.
- **Swap (`free -h`)**: `4.0 GiB` total, `4.0 GiB` used, `340 KiB` free.
- **Swap I/O (`vmstat 1 3`)**: `si=0..3`, `so=0..6` (idle swap; no active thrashing).
- **Memory PSI (`/proc/pressure/memory`)**: `some avg10=0.00 avg60=0.00 avg300=0.11`, `full avg10=0.00 avg60=0.00 avg300=0.06`.
- **Host `/proc/vmstat`**: `pswpin=2566888`, `pswpout=5031913`, `oom_kill=1` (historical host counter; `0` OOMs/restarts across all 21 Signal Engine & test containers).
- **Disk (`df -h .`)**: `/dev/sda1` `96G` total, `70G` used, `27G` available (`73%`).
