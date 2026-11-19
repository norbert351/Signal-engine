#!/usr/bin/env python3
"""Run reproducible Stage 2 strategy hypothesis validation on exported staging candles."""

import json
import sys
from decimal import Decimal
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "services" / "research"))

from signal_engine_research.backtest import Bar
from signal_engine_research.models import COST_SCENARIOS
from signal_engine_research.validation import validate_hypothesis


def main() -> None:
    if len(sys.argv) < 2:
        print("Usage: run_phase8_research_validation.py <candles.json>", file=sys.stderr)
        sys.exit(1)
    raw = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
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

    results = {}
    for hid in ("CTB-SR-PIN-ENGULF", "WADE-SWEEP-BMS", "EMP-DAY-1"):
        ds_sub = (
            [d for d in datasets_all if d["timeframe"] in ("15m", "1h")]
            if hid == "EMP-DAY-1"
            else datasets_all
        )
        results[hid] = validate_hypothesis(hid, ds_sub, COST_SCENARIOS["base"])

    print(json.dumps(results, indent=2, default=str))


if __name__ == "__main__":
    main()
