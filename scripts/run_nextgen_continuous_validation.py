#!/usr/bin/env python3
"""
Next-Gen Continuous Research Validation & Drift Monitor
- Single-instance flock + nice + resource preflight
- Pure read-only research job: never touches EXP-08, EXP-09, EXP-10, TONUSDT, or production
- Generates research/next_generation_intelligence/continuous_validation_report.json
"""

from __future__ import annotations

import fcntl
import json
import os
import sys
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
    oos_exp = entry.get("oosExp20bps")
    overall_pf = entry.get("overallPf20bps")
    max_dd = entry.get("maxDrawdownPct20bps")
    cal = entry.get("oosCalibration") or {}
    cal_brier = cal.get("brier")
    cal_base = cal.get("baselineBrier")
    cal_worse_than_base = (
        cal_brier is not None and cal_base is not None and float(cal_brier) > float(cal_base) + 0.01
    )

    triggers: list[str] = []
    if trades < 20 or oos_trades < 15:
        triggers.append(f"INSUFFICIENT_SAMPLES:total={trades},oos={oos_trades}")
        severity = "INSUFFICIENT"
    else:
        if oos_exp is not None and float(oos_exp) < -0.1:
            triggers.append(f"NEGATIVE_OOS_EXPECTANCY:{oos_exp}")
        elif oos_exp is not None and float(oos_exp) < 0:
            triggers.append(f"SUB_BREAKEVEN_OOS_EXPECTANCY:{oos_exp}")
        if overall_pf is not None and float(overall_pf) < 0.85:
            triggers.append(f"LOW_PF:{overall_pf}")
        elif overall_pf is not None and float(overall_pf) < 1.0:
            triggers.append(f"SUB_1_PF:{overall_pf}")
        if max_dd is not None and float(max_dd) > 20.0:
            triggers.append(f"EXCESS_DRAWDOWN:{max_dd}%")
        if cal_worse_than_base:
            triggers.append(f"CALIBRATION_BELOW_BASELINE:{cal_brier}>{cal_base}")

        if (
            (oos_exp is not None and float(oos_exp) < -0.1)
            or (overall_pf is not None and float(overall_pf) < 0.85)
            or (max_dd is not None and float(max_dd) > 25.0)
        ):
            severity = "CRITICAL"
        elif (
            (oos_exp is not None and float(oos_exp) < 0)
            or (overall_pf is not None and float(overall_pf) < 1.0)
            or cal_worse_than_base
        ):
            severity = "DEGRADED"
        elif (max_dd is not None and float(max_dd) > 15.0) or (
            oos_exp is not None and float(oos_exp) < 0.03
        ):
            severity = "WATCH"
        else:
            severity = "HEALTHY"

    return {
        "strategyId": entry.get("strategyId"),
        "configHash": entry.get("configHash"),
        "status": "DISABLED",
        "qualified": bool(entry.get("qualified", False)),
        "tradingExecution": False,
        "autoRetrainAllowed": False,
        "autoPromotionAllowed": False,
        "severity": severity,
        "oosTrades": oos_trades,
        "oosExp20bps": oos_exp,
        "overallPf20bps": overall_pf,
        "maxDrawdownPct20bps": max_dd,
        "triggers": triggers,
        "recommendedAction": (
            "COLLECT_MORE_EVIDENCE"
            if severity == "INSUFFICIENT"
            else "KEEP_DISABLED"
            if severity in ("CRITICAL", "DEGRADED")
            else "REVIEW"
            if severity == "WATCH"
            else "MONITOR"
        ),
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
        "version": "ng-continuous-validation-v1",
        "tradingExecution": False,
        "autoRetrainAllowed": False,
        "autoPromotionAllowed": False,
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
        DEFAULT_OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
        DEFAULT_OUT_PATH.write_text(json.dumps(report, indent=2))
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
