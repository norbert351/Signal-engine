#!/usr/bin/env python3
"""
Data quality, coverage, and integrity verification for Next-Gen Crypto Research.
Checks across all 19 enabled crypto_perpetual symbols x (15m, 1h, 4h, 1d):
  - Duplicate (instrument_id, timeframe, open_time) groups
  - Timestamp gaps (expected_bars vs actual_bars)
  - OHLC/volume invariants (open,high,low,close > 0, high >= max(o,c,l), low <= min(o,c,h), volume >= 0)
  - Bar alignment (open_time % period_seconds == 0)
  - TONUSDT excluded / disabled
"""
from __future__ import annotations

import json
import subprocess
from dataclasses import dataclass
from pathlib import Path
from typing import Any

TIMEFRAME_PERIOD_SEC = {
    "15m": 900,
    "1h": 3600,
    "4h": 14400,
    "1d": 86400,
}


@dataclass(frozen=True)
class CoverageRow:
    symbol: str
    timeframe: str
    bars: int
    expected_bars: int
    missing_bars: int
    min_utc: str
    max_utc: str
    bad_ohlc: int
    unaligned: int


def compute_expected_bars(min_epoch_sec: int, max_epoch_sec: int, step_sec: int) -> int:
    if max_epoch_sec < min_epoch_sec or step_sec <= 0:
        return 0
    return ((max_epoch_sec - min_epoch_sec) // step_sec) + 1


def psql_query(sql: str) -> str:
    cmd = [
        "docker", "exec", "-i", "signal-engine-staging-postgres",
        "sh", "-c", 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -t -A -F "|" -v ON_ERROR_STOP=1',
    ]
    res = subprocess.run(cmd, input=sql, text=True, capture_output=True, check=True)
    return res.stdout.strip()


def run_verification(output_json: Path | None = None) -> dict[str, Any]:
    dup_sql = """
    SELECT count(*) FROM (
      SELECT instrument_id, timeframe, open_time
      FROM market_candles
      GROUP BY 1, 2, 3 HAVING count(*) > 1
    ) d;
    """
    dup_groups = int(psql_query(dup_sql) or "0")

    ton_sql = "SELECT enabled::text || '|' || available::text FROM instruments WHERE symbol = 'TONUSDT';"
    ton_state = psql_query(ton_sql)

    cov_sql = """
    SELECT i.symbol,
           mc.timeframe,
           count(*)::bigint AS bars,
           EXTRACT(EPOCH FROM min(mc.open_time))::bigint AS min_epoch,
           EXTRACT(EPOCH FROM max(mc.open_time))::bigint AS max_epoch,
           to_char(min(mc.open_time) AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI') AS min_utc,
           to_char(max(mc.open_time) AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI') AS max_utc,
           count(*) FILTER (
             WHERE mc.open <= 0 OR mc.high <= 0 OR mc.low <= 0 OR mc.close <= 0
                OR mc.volume < 0
                OR mc.high < GREATEST(mc.open, mc.close, mc.low)
                OR mc.low > LEAST(mc.open, mc.close, mc.high)
           )::bigint AS bad_ohlc,
           count(*) FILTER (
             WHERE (EXTRACT(EPOCH FROM mc.open_time)::bigint % CASE mc.timeframe
               WHEN '15m' THEN 900
               WHEN '1h' THEN 3600
               WHEN '4h' THEN 14400
               WHEN '1d' THEN 86400
               ELSE 60
             END) <> 0
           )::bigint AS unaligned
    FROM market_candles mc
    JOIN instruments i ON i.id = mc.instrument_id
    WHERE i.market = 'crypto_perpetual' AND i.enabled = true
      AND mc.timeframe IN ('15m', '1h', '4h', '1d')
    GROUP BY i.symbol, mc.timeframe
    ORDER BY mc.timeframe, i.symbol;
    """
    raw_lines = [ln for ln in psql_query(cov_sql).splitlines() if ln.strip()]
    rows: list[dict[str, Any]] = []
    total_missing = 0
    total_bad_ohlc = 0
    total_unaligned = 0

    for line in raw_lines:
        sym, tf, bars_s, min_ep_s, max_ep_s, min_utc, max_utc, bad_s, unal_s = line.split("|")
        bars = int(bars_s)
        expected = compute_expected_bars(int(min_ep_s), int(max_ep_s), TIMEFRAME_PERIOD_SEC[tf])
        missing = expected - bars
        bad_ohlc = int(bad_s)
        unaligned = int(unal_s)
        total_missing += max(0, missing)
        total_bad_ohlc += bad_ohlc
        total_unaligned += unaligned
        rows.append({
            "symbol": sym,
            "timeframe": tf,
            "bars": bars,
            "expected_bars": expected,
            "missing_bars": missing,
            "min_utc": min_utc,
            "max_utc": max_utc,
            "bad_ohlc": bad_ohlc,
            "unaligned": unaligned,
        })

    report = {
        "duplicate_groups": dup_groups,
        "tonusdt_state": ton_state,
        "series_count": len(rows),
        "total_missing_bars": total_missing,
        "total_bad_ohlc": total_bad_ohlc,
        "total_unaligned": total_unaligned,
        "rows": rows,
    }
    if output_json is not None:
        output_json.parent.mkdir(parents=True, exist_ok=True)
        output_json.write_text(json.dumps(report, indent=2) + "\n")
    return report


if __name__ == "__main__":
    out_path = Path("/home/deploy/Signal-engine/research/crypto_next_generation/data_quality_report.json")
    rep = run_verification(out_path)
    print(
        f"series={rep['series_count']} dup_groups={rep['duplicate_groups']} "
        f"missing={rep['total_missing_bars']} bad_ohlc={rep['total_bad_ohlc']} "
        f"unaligned={rep['total_unaligned']} tonusdt={rep['tonusdt_state']}"
    )
