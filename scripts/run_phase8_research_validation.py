#!/usr/bin/env python3
"""Run reproducible Stage 2 strategy hypothesis validation on exported staging candles."""

import argparse
import json
import sys
from decimal import Decimal
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "services" / "research"))

from signal_engine_research.backtest import Bar
from signal_engine_research.job_runner import ResumableExperiment, atomic_write_json
from signal_engine_research.models import COST_SCENARIOS
from signal_engine_research.validation import validate_hypothesis


def main() -> None:
    parser = argparse.ArgumentParser(description="Run Stage 2 strategy hypothesis validation on exported candles.")
    parser.add_argument("candles_json", type=Path, help="Path to exported staging candles JSON")
    parser.add_argument("--output", type=Path, default=None, help="Optional output JSON file path")
    args = parser.parse_args()

    raw = json.loads(args.candles_json.read_text(encoding="utf-8"))
    by_pair: dict[tuple[str, str], list[Bar]] = {}
    for row in raw:
        key = (row["symbol"], row["timeframe"])
        by_pair.setdefault(key, []).append(
            Bar(
                timestamp=int(row["open_ms"]),
                close_timestamp=int(row["close_ms"]),
                open=Decimal(str(row["open"])),
                high=Decimal(str(row["high"])),
                low=Decimal(str(row["low"])),
                close=Decimal(str(row["close"])),
                volume=Decimal(str(row["volume"] or "0")),
                complete=True,
            )
        )

    datasets_all = []
    for (sym, tf), bars in sorted(by_pair.items()):
        if tf not in ("15m", "1h", "4h"):
            continue
        trend_tf = "4h" if tf in ("15m", "1h") else "1d"
        trend_bars = by_pair.get((sym, trend_tf), bars)
        datasets_all.append({"symbol": sym, "timeframe": tf, "bars": bars, "trend_bars": trend_bars})

    resumable = ResumableExperiment.from_env()
    results = {}
    for hid in ("CTB-SR-PIN-ENGULF", "WADE-SWEEP-BMS", "EMP-DAY-1"):
        if resumable is not None and resumable.is_stage_completed(hid):
            print(f"[resume] Skipping completed hypothesis stage {hid}", file=sys.stderr, flush=True)
            results[hid] = resumable.load_stage(hid)
            continue
        print(f"[run] Validating hypothesis {hid}...", file=sys.stderr, flush=True)
        ds_sub = (
            [d for d in datasets_all if d["timeframe"] in ("15m", "1h")]
            if hid == "EMP-DAY-1"
            else datasets_all
        )
        results[hid] = validate_hypothesis(hid, ds_sub, COST_SCENARIOS["base"])
        if resumable is not None:
            resumable.save_stage(hid, results[hid])

    if resumable is not None:
        resumable.publish_final(results, output_path=args.output)
    elif args.output is not None:
        atomic_write_json(args.output, results)
    else:
        print(json.dumps(results, indent=2, default=str))


if __name__ == "__main__":
    main()
