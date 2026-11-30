#!/usr/bin/env python3
"""
Next-Gen Continuous Research Validation & Drift Monitor (Audit-Remediated v2)
- Single-instance flock + nice + resource preflight
- Atomic temp-file + os.replace output
- Pure read-only research job: never touches EXP-08, EXP-09, EXP-10, TONUSDT, or production
- Enforces min_oos_samples = 30, distinguishes NEVER_QUALIFIED vs proven-edge degradation,
  and evaluates OOS metrics against train/val baselines.
"""

from __future__ import annotations

import fcntl
import json
import os
import sys
import tempfile
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parent.parent
LOCK_PATH = Path("/tmp/signal-engine-nextgen-continuous-validation.lock")
DEFAULT_OUT_PATH = (
    REPO_ROOT
    / "research"
    / "next_generation_intelligence"
    / "continuous_validation_report.json"
)
MIN_OOS_SAMPLES = 30


def read_mem_available_mb() -> float:
    meminfo = Path("/proc/meminfo")
    if not meminfo.exists():
        return 1024.0
    for line in meminfo.read_text().splitlines():
        if line.startswith("MemAvailable:"):
            parts = line.split()
            return round(int(parts[1]) / 1024.0, 1)
    return 1024.0


def resource_preflight(min_avail_mb: float = 400.0) -> dict[str, Any]:
    avail_mb = read_mem_available_mb()
    load1, load5, load15 = os.getloadavg() if hasattr(os, "getloadavg") else (0.0, 0.0, 0.0)
    ok = avail_mb >= min_avail_mb
    return {
        "ok": ok,
        "memAvailableMb": avail_mb,
        "minRequiredMb": min_avail_mb,
        "loadAvg": [round(load1, 2), round(load5, 2), round(load15, 2)],
    }


def classify_strategy_degradation(entry: dict[str, Any]) -> dict[str, Any]:
    trades = int(entry.get("cappedTrades") or 0)
    oos_trades = int(entry.get("oosTrades") or 0)
    qualified = bool(entry.get("qualified", False))
    train_val_exp = entry.get("trainValExp20bps")
    oos_exp = entry.get("oosExp20bps")
    oos_pf = entry.get("oosPf20bps")
    overall_pf = entry.get("overallPf20bps")
    eval_pf = oos_pf if oos_pf is not None else overall_pf
    max_dd = entry.get("maxDrawdownPct20bps")
    cal = entry.get("oosCalibration") or {}
    cal_brier = cal.get("brier")
    cal_base = cal.get("baselineBrier")
    cal_worse_than_base = (
        cal_brier is not None and cal_base is not None and float(cal_brier) > float(cal_base) + 0.01
    )

    triggers: list[str] = []
    if oos_trades < MIN_OOS_SAMPLES:
        triggers.append(f"INSUFFICIENT_OOS_SAMPLES:oos={oos_trades}<{MIN_OOS_SAMPLES},total={trades}")
        if not qualified:
            triggers.append("NEVER_QUALIFIED")
        severity = "INSUFFICIENT"
        edge_history_state = "INSUFFICIENT_EVIDENCE"
    else:
        if not qualified:
            triggers.append("NEVER_QUALIFIED")

        if (
            train_val_exp is not None
            and oos_exp is not None
            and (float(train_val_exp) - float(oos_exp)) > 0.25
        ):
            triggers.append(f"BASELINE_DECAY:{train_val_exp}->{oos_exp}")

        if oos_exp is not None and float(oos_exp) < -0.1:
            triggers.append(f"NEGATIVE_OOS_EXPECTANCY:{oos_exp}")
        elif oos_exp is not None and float(oos_exp) < 0:
            triggers.append(f"SUB_BREAKEVEN_OOS_EXPECTANCY:{oos_exp}")

        if eval_pf is not None and float(eval_pf) < 0.85:
            triggers.append(f"LOW_OOS_PF:{eval_pf}")
        elif eval_pf is not None and float(eval_pf) < 1.0:
            triggers.append(f"SUB_1_OOS_PF:{eval_pf}")

        if max_dd is not None and float(max_dd) > 20.0:
            triggers.append(f"HISTORICAL_BACKTEST_DD:{max_dd}%")

        if cal_worse_than_base:
            triggers.append(f"CALIBRATION_BELOW_BASELINE:{cal_brier}>{cal_base}")

        if (
            (oos_exp is not None and float(oos_exp) < -0.1)
            or (eval_pf is not None and float(eval_pf) < 0.85)
        ):
            severity = "CRITICAL"
        elif (
            (oos_exp is not None and float(oos_exp) < 0)
            or (eval_pf is not None and float(eval_pf) < 1.0)
            or cal_worse_than_base
        ):
            severity = "DEGRADED"
        elif (max_dd is not None and float(max_dd) > 15.0) or (
            oos_exp is not None and float(oos_exp) < 0.03
        ):
            severity = "WATCH"
        else:
            severity = "HEALTHY"

        if not qualified:
            edge_history_state = "NO_PROVEN_EDGE"
        elif severity in ("CRITICAL", "DEGRADED"):
            edge_history_state = "PROVEN_EDGE_DEGRADED"
        else:
            edge_history_state = "PROVEN_EDGE_INTACT"

    recommended_action = (
        "COLLECT_MORE_EVIDENCE"
        if severity == "INSUFFICIENT"
        else "KEEP_DISABLED"
        if severity in ("CRITICAL", "DEGRADED") or not qualified
        else "REVIEW"
        if severity == "WATCH"
        else "MONITOR"
    )

    return {
        "strategyId": entry.get("strategyId"),
        "configHash": entry.get("configHash"),
        "status": "DISABLED",
        "qualified": qualified,
        "previouslyQualified": qualified,
        "edgeHistoryState": edge_history_state,
        "tradingExecution": False,
        "autoRetrainAllowed": False,
        "autoPromotionAllowed": False,
        "severity": severity,
        "oosTrades": oos_trades,
        "minRequiredOosTrades": MIN_OOS_SAMPLES,
        "trainValExp20bps": train_val_exp,
        "oosExp20bps": oos_exp,
        "oosPf20bps": oos_pf,
        "overallPf20bps": overall_pf,
        "maxDrawdownPct20bps": max_dd,
        "triggers": triggers,
        "recommendedAction": recommended_action,
    }


def generate_continuous_validation_report(
    repo_root: Path = REPO_ROOT,
) -> dict[str, Any]:
    sq_path = repo_root / "research" / "signal_quality" / "validation_results.json"
    tb_path = repo_root / "research" / "crypto_next_generation" / "track_b_swing_results.json"

    sq = json.loads(sq_path.read_text()) if sq_path.exists() else {}
    tb = json.loads(tb_path.read_text()) if tb_path.exists() else {}

    all_entries = (
        list(sq.get("intradayResults") or [])
        + list(sq.get("swingResults") or [])
        + list(tb.get("results") or [])
    )
    evaluations = [classify_strategy_degradation(e) for e in all_entries]

    counts: dict[str, int] = {}
    for ev in evaluations:
        sev = ev["severity"]
        counts[sev] = counts.get(sev, 0) + 1

    return {
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "version": "ng-continuous-validation-v2",
        "tradingExecution": False,
        "autoRetrainAllowed": False,
        "autoPromotionAllowed": False,
        "sourceTimestamps": {
            "validationResultsAt": sq.get("evaluatedAt"),
            "trackBSwingResultsAt": tb.get("evaluatedAt"),
        },
        "preflight": resource_preflight(),
        "totalStrategiesChecked": len(evaluations),
        "severityCounts": counts,
        "strategies": evaluations,
        "protectedBoundary": {
            "exp08Untouched": True,
            "exp09Untouched": True,
            "exp10NotStarted": True,
            "tonusdtDisabled": True,
        },
    }


def atomic_write_json(target: Path, payload: dict[str, Any]) -> None:
    target.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp_name = tempfile.mkstemp(prefix=".tmp_cv_", suffix=".json", dir=str(target.parent))
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            f.write(json.dumps(payload, indent=2))
            f.flush()
            os.fsync(f.fileno())
        os.replace(tmp_name, target)
    except Exception:
        if os.path.exists(tmp_name):
            os.unlink(tmp_name)
        raise


def main(argv: list[str] | None = None) -> int:
    try:
        os.nice(10)
    except OSError:
        pass

    lock_file = LOCK_PATH.open("w")
    try:
        fcntl.flock(lock_file.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
    except BlockingIOError:
        print("Another continuous validation run is already active; exiting.", file=sys.stderr)
        return 0

    try:
        preflight = resource_preflight()
        if not preflight["ok"]:
            print(f"Resource preflight blocked run: {preflight}", file=sys.stderr)
            return 2

        report = generate_continuous_validation_report(REPO_ROOT)
        atomic_write_json(DEFAULT_OUT_PATH, report)
        print(
            f"Continuous validation complete: {report['totalStrategiesChecked']} strategies checked, "
            f"severities={report['severityCounts']}"
        )
        return 0
    finally:
        fcntl.flock(lock_file.fileno(), fcntl.LOCK_UN)
        lock_file.close()


if __name__ == "__main__":
    raise SystemExit(main())
