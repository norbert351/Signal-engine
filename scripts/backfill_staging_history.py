#!/usr/bin/env python3
"""Backfill historical completed Binance USD-M candles into staging Postgres (non-destructive ON CONFLICT DO NOTHING)."""

import json
import sys
import time
import urllib.request
from datetime import datetime, timezone

SYMBOLS = ["BTCUSDT", "ETHUSDT", "BNBUSDT", "SOLUSDT"]
INTERVALS = {
    "15m": (900_000, 30),   # 30 days (~2,880 candles)
    "1h": (3_600_000, 90),  # 90 days (~2,160 candles)
    "4h": (14_400_000, 180), # 180 days (~1,080 candles)
}


def fetch_klines(symbol: str, interval: str, start_ms: int, end_ms: int) -> list[list]:
    rows: list[list] = []
    cursor = start_ms
    while cursor < end_ms:
        url = (
            f"https://fapi.binance.com/fapi/v1/klines"
            f"?symbol={symbol}&interval={interval}&startTime={cursor}&endTime={end_ms}&limit=1500"
        )
        req = urllib.request.Request(url, headers={"User-Agent": "signal-engine-research/1.0"})
        with urllib.request.urlopen(req, timeout=20) as resp:
            batch = json.loads(resp.read().decode("utf-8"))
        if not batch:
            break
        rows.extend(batch)
        last_open = int(batch[-1][0])
        if last_open <= cursor:
            break
        cursor = last_open + 1
        if len(batch) < 1500:
            break
        time.sleep(0.1)
    return rows


def main() -> None:
    now_ms = int(datetime.now(timezone.utc).timestamp() * 1000)
    print("BEGIN;")
    total_emitted = 0
    for symbol in SYMBOLS:
        for tf, (step_ms, days) in INTERVALS.items():
            start_ms = now_ms - days * 86_400_000
            end_ms = now_ms - step_ms  # strictly completed candles
            try:
                klines = fetch_klines(symbol, tf, start_ms, end_ms)
            except Exception as exc:
                print(f"-- ERROR fetching {symbol} {tf}: {exc}", file=sys.stderr)
                continue
            for k in klines:
                open_ms = int(k[0])
                close_ms = int(k[6])
                if close_ms >= now_ms:
                    continue
                o, h, l, c, v = k[1], k[2], k[3], k[4], k[5]
                if min(float(o), float(h), float(l), float(c)) <= 0:
                    continue
                if float(h) < max(float(o), float(c), float(l)) or float(l) > min(float(o), float(c), float(h)):
                    continue
                open_iso = datetime.fromtimestamp(open_ms / 1000, tz=timezone.utc).isoformat()
                close_iso = datetime.fromtimestamp(close_ms / 1000, tz=timezone.utc).isoformat()
                print(
                    f"INSERT INTO market_candles (instrument_id, timeframe, open_time, close_time, open, high, low, close, volume, is_complete, source) "
                    f"SELECT id, '{tf}', '{open_iso}', '{close_iso}', {o}, {h}, {l}, {c}, {v}, true, 'binance_usdm_backfill' "
                    f"FROM instruments WHERE symbol = '{symbol}' AND provider = 'binance_usdm' "
                    f"ON CONFLICT (instrument_id, timeframe, open_time) DO NOTHING;"
                )
                total_emitted += 1
    print("COMMIT;")
    print(f"-- Emitted {total_emitted} candidate inserts", file=sys.stderr)


if __name__ == "__main__":
    main()
