# Signal Engine — Prospective Shadow Evidence Plan & Monitoring Report

**Date (UTC):** `2026-12-04`
**Monitoring Version:** `exp-mon-v1` (`15 */2 * * *` UTC)

---

## 1. Current Protected Experiment State (`signal_engine_staging`, `2026-12-04`)

| Experiment ID | State | Frozen Hash | Schedule (UTC) | Unique Obs. Days | Accepted / Rejected | Resolved / Unresolved | Status |
|---|---|---|---|---:|---:|---:|---|
| `EXP-08-FORWARD-SHADOW-V1` | `RUNNING` | `b62f70677f206c08` | `2 * * * *` | `4 / 30` | `5 / 20` | `5 / 0` | `HEALTHY_WITH_SIGNALS` |
| `EXP-09-HTF-A2-BFG-SHADOW-V1` | `RUNNING` | `f97254aabcaeb0b8` | `2 */4 * * *` | `11 / 30` | `23 / 220` | `18 / 5` | `HEALTHY_WITH_SIGNALS` |
| `EXP-10-SWING-1D-DONCHIAN-SHADOW-V1` | `RUNNING` | `6c454019d7daddf2` | `8 0 * * *` | `1 / 30` | `0 / 0` | `0 / 0` | **`MISSED` (`MISSED_SCHEDULED_EXECUTION`)** |

---

## 2. Critical Operational Finding: `EXP-10` Cron Permission Defect

- `/tmp/exp10-forward-shadow.log` shows 3 failed cron invocations (`Dec 2`, `Dec 3`, `Dec 4` at `00:08 UTC`):
  `/bin/sh: 1: /home/deploy/Signal-engine/scripts/run_exp10_forward_shadow_cron.sh: Permission denied`
- **Root Cause:** `scripts/run_exp10_forward_shadow_cron.sh` was created without `+x` (`-rw-r--r--`).
- **Action Required (Owner-Authorized Remediation):** Run `chmod +x /home/deploy/Signal-engine/scripts/run_exp10_forward_shadow_cron.sh` and **never** backfill the 3 missed days (`2026-12-02`..`2026-12-04`) so prospective evidence integrity remains uncontaminated.

---

## 3. Prospective Evidence Rules & Next-Step Shadow Policy

1. **No Backfilling or Duplicate Inflation:** Only genuine scheduled prospective runs count toward the `30` unique observation days and `30` resolved OOS outcomes minimum.
2. **New Improvement Variants:** Any `IMP-*` variant promoted to shadow observation must receive a new `EXP-*` identifier, frozen hash, separate cron slot, and `SHADOW_ONLY` registry status (`0` public Telegram authorization).
3. **Separation of Concerns:** `HEALTHY` monitoring status never implies statistical qualification or owner approval.
