#!/usr/bin/env python3
"""
Weight-aware, resumable, idempotent backfill for the 15 stale crypto symbols in signal_engine_staging.
Order: 15m, 1h, 4h, 1d first (catch-up from 2026-11-20), then 5m (30d), then 1m (30d).
Runs with single-instance lock, resource preflight, checkpointing, and per-symbol gap detection.
"""
from __future__ import annotations

import fcntl
import json
import os
import subprocess
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

SYMBOLS = [
    "XRPUSDT", "DOGEUSDT", "ADAUSDT", "LINKUSDT", "AVAXUSDT",
    "LTCUSDT", "DOTUSDT", "TRXUSDT", "SUIUSDT", "NEARUSDT",
    "APTUSDT", "ARBUSDT", "OPUSDT", "UNIUSDT", "BCHUSDT",
]

# (timeframe, period_ms, default_lookback_days)
TIMEFRAMES = [
    ("15m", 900_000, 10),
    ("1h", 3_600_000, 10),
    ("4h", 14_400_000, 10),
    ("1d", 86_400_000, 10),
    ("5m", 300_000, 30),
    ("1m", 60_000, 30),
]

LOCK_PATH = Path("/tmp/se-crypto-backfill.lock")
CHECKPOINT_PATH = Path("/home/deploy/Signal-engine/backups/backfill_crypto_15_checkpoint.json")
WEIGHT_LIMIT_SOFT = 1500  # Binance USD-M 2400/min limit; keep 900 headroom


def check_preflight() -> tuple[bool, dict]:
    meminfo = Path("/proc/meminfo").read_text()
    avail_kb = 0
    for line in meminfo.splitlines():
        if line.startswith("MemAvailable:"):
            avail_kb = int(line.split()[1])
            break
    avail_mb = avail_kb / 1024.0

    mem_psi = 0.0
    try:
        for tok in Path("/proc/pressure/memory").read_text().splitlines()[0].split():
            if tok.startswith("avg10="):
                mem_psi = float(tok.split("=")[1])
    except Exception:
        pass

    cpu_psi_60 = 0.0
    try:
        for tok in Path("/proc/pressure/cpu").read_text().splitlines()[0].split():
            if tok.startswith("avg60="):
                cpu_psi_60 = float(tok.split("=")[1])
    except Exception:
        pass

    ok = avail_mb >= 1536.0 and mem_psi <= 10.0 and cpu_psi_60 <= 60.0
    return ok, {
        "avail_mb": round(avail_mb, 1),
        "mem_psi_avg10": mem_psi,
        "cpu_psi_avg60": cpu_psi_60,
    }


def psql_exec(sql: str) -> str:
    cmd = [
        "docker", "exec", "-i", "signal-engine-staging-postgres",
        "sh", "-c", 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -t -A -v ON_ERROR_STOP=1'
    ]
    res = subprocess.run(cmd, input=sql, text=True, capture_output=True, check=True)
    return res.stdout.strip()


def fetch_klines(symbol: str, interval: str, start_ms: int, end_ms: int) -> tuple[list[list], int]:
    url = (
        f"https://fapi.binance.com/fapi/v1/klines"
        f"?symbol={symbol}&interval={interval}&startTime={start_ms}&endTime={end_ms}&limit=1500"
    )
    req = urllib.request.Request(url, headers={"User-Agent": "signal-engine-backfill/1.0"})
    try:
        with urllib.request.urlopen(req, timeout=20) as resp:
            used_weight = int(resp.headers.get("X-MBX-USED-WEIGHT-1M", "0") or "0")
            data = json.loads(resp.read().decode("utf-8"))
            return data, used_weight
    except urllib.error.HTTPError as e:
        if e.code in (418, 429):
            retry_after = int(e.headers.get("Retry-After", "60") or "60")
            print(f"[rate-limit] HTTP {e.code} on {symbol} {interval}; sleeping {retry_after}s", flush=True)
            time.sleep(retry_after + 1)
            return fetch_klines(symbol, interval, start_ms, end_ms)
        raise


def insert_candles(symbol: str, tf: str, klines: list[list], now_ms: int) -> int:
    values = []
    for k in klines:
        open_ms = int(k[0])
        close_ms = int(k[6])
        if close_ms >= now_ms:
            continue
        o, h, l, c, v = float(k[1]), float(k[2]), float(k[3]), float(k[4]), float(k[5])
        if min(o, h, l, c) <= 0:
            continue
        if h < max(o, c, l) or l > min(o, c, h):
            continue
        open_iso = datetime.fromtimestamp(open_ms / 1000, tz=timezone.utc).isoformat()
        close_iso = datetime.fromtimestamp(close_ms / 1000, tz=timezone.utc).isoformat()
        values.append(f"('{tf}', '{open_iso}'::timestamptz, '{close_iso}'::timestamptz, {k[1]}, {k[2]}, {k[3]}, {k[4]}, {k[5]})")

    if not values:
        return 0

    inserted_total = 0
    for i in range(0, len(values), 1500):
        chunk = ",\n".join(values[i:i + 1500])
        sql = f"""
WITH inst AS (
  SELECT id FROM instruments WHERE symbol = '{symbol}' AND provider = 'binance_usdm' LIMIT 1
),
v(tf, ot, ct, o, h, l, c, vol) AS (
  VALUES {chunk}
),
ins AS (
  INSERT INTO market_candles (instrument_id, timeframe, open_time, close_time, open, high, low, close, volume, is_complete, source)
  SELECT inst.id, v.tf, v.ot, v.ct, v.o, v.h, v.l, v.c, v.vol, true, 'binance_usdm_backfill'
  FROM inst CROSS JOIN v
  ON CONFLICT (instrument_id, timeframe, open_time) DO NOTHING
  RETURNING 1
)
SELECT count(*) FROM ins;
"""
        out = psql_exec(sql)
        inserted_total += int(out.splitlines()[-1] or "0")
    return inserted_total


def check_symbol_gaps(symbol: str, window_days: int = 30) -> dict[str, dict]:
    report = {}
    for tf, period_ms, _ in TIMEFRAMES:
        sec = period_ms // 1000
        days = 30 if tf in ("1m", "5m") else 10
        sql = f"""
WITH inst AS (SELECT id FROM instruments WHERE symbol = '{symbol}' AND provider = 'binance_usdm' LIMIT 1),
bounds AS (
  SELECT
    date_trunc('minute', now() - interval '{days} days') AS win_start,
    max(open_time) AS max_ot,
    min(open_time) FILTER (WHERE open_time >= now() - interval '{days} days') AS min_ot,
    count(*) FILTER (WHERE open_time >= now() - interval '{days} days' AND is_complete) AS cnt
  FROM market_candles, inst
  WHERE instrument_id = inst.id AND timeframe = '{tf}'
)
SELECT
  coalesce(cnt, 0),
  coalesce(extract(epoch FROM (max_ot - min_ot))::bigint / {sec} + 1, 0) AS expected_span,
  round(extract(epoch FROM (now() - max_ot)))::bigint AS age_sec
FROM bounds;
"""
        out = psql_exec(sql)
        parts = out.splitlines()[-1].split("|")
        cnt = int(parts[0] or 0)
        exp_span = int(parts[1] or 0)
        age_sec = int(parts[2] or 999999) if parts[2] else 999999
        gaps = max(0, exp_span - cnt)
        report[tf] = {"count": cnt, "expected_span": exp_span, "gaps": gaps, "age_sec": age_sec}
    return report


def main() -> int:
    lock_fd = open(LOCK_PATH, "w")
    try:
        fcntl.flock(lock_fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except BlockingIOError:
        print("ABORT: another backfill instance is already running", file=sys.stderr)
        return 1

    ok, metrics = check_preflight()
    print(f"[preflight] ok={ok} {json.dumps(metrics)}", flush=True)
    if not ok:
        print("ABORT: host resource preflight failed; wait and retry", file=sys.stderr)
        return 2

    checkpoint = {}
    if CHECKPOINT_PATH.exists():
        checkpoint = json.loads(CHECKPOINT_PATH.read_text())

    now_ms = int(datetime.now(timezone.utc).timestamp() * 1000)

    for symbol in SYMBOLS:
        sym_ck = checkpoint.setdefault(symbol, {})
        for tf, period_ms, lookback_days in TIMEFRAMES:
            if sym_ck.get(tf) == "done":
                continue
            end_ms = now_ms - period_ms
            start_ms = now_ms - lookback_days * 86_400_000
            # Check latest existing candle for incremental catch-up on 15m/1h/4h/1d
            if tf in ("15m", "1h", "4h", "1d"):
                latest_out = psql_exec(f"""
SELECT coalesce(extract(epoch FROM max(open_time))::bigint * 1000, 0)
FROM market_candles c
JOIN instruments i ON i.id = c.instrument_id
WHERE i.symbol = '{symbol}' AND i.provider = 'binance_usdm' AND c.timeframe = '{tf}' AND c.is_complete;
""")
                latest_ot = int(latest_out.splitlines()[-1] or "0")
                if latest_ot > start_ms:
                    start_ms = latest_ot

            cursor = start_ms
            tf_inserted = 0
            while cursor < end_ms:
                klines, used_weight = fetch_klines(symbol, tf, cursor, end_ms)
                if not klines:
                    break
                tf_inserted += insert_candles(symbol, tf, klines, now_ms)
                last_open = int(klines[-1][0])
                if last_open <= cursor:
                    break
                cursor = last_open + period_ms
                if used_weight >= WEIGHT_LIMIT_SOFT:
                    print(f"[weight] used={used_weight} >= {WEIGHT_LIMIT_SOFT}; pausing 15s", flush=True)
                    time.sleep(15)
                else:
                    time.sleep(0.15)
                if len(klines) < 1500:
                    break

            sym_ck[tf] = "done"
            CHECKPOINT_PATH.write_text(json.dumps(checkpoint, indent=2))
            print(f"[backfill] {symbol} {tf}: inserted={tf_inserted}", flush=True)

        gaps = check_symbol_gaps(symbol)
        print(f"[gap-check] {symbol}: {json.dumps(gaps)}", flush=True)

    print("[done] All 15 symbols backfilled and gap-checked.", flush=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
