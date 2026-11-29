#!/usr/bin/env python3
"""
Detached, resumable, weight-aware Binance USD-M historical backfill for Next-Gen Crypto Research.
Priority order:
  1. 1h -> 3 years (1095 days)
  2. 4h -> 3 years (1095 days)
  3. 1d -> 3 years (1095 days)
  4. 15m -> 2 years (730 days)

Covers all 19 enabled crypto_perpetual symbols (never TONUSDT).
Uses single-instance flock, resource preflight, JSON checkpointing, HTTP 429/418 backoff,
X-MBX-USED-WEIGHT-1M throttling, and idempotent PostgreSQL upserts.
"""
from __future__ import annotations

import argparse
import fcntl
import json
import os
import subprocess
import sys
import time
import urllib.error
import urllib.request
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Callable

SYMBOLS = [
    "BTCUSDT", "ETHUSDT", "BNBUSDT", "SOLUSDT", "XRPUSDT",
    "DOGEUSDT", "ADAUSDT", "LINKUSDT", "AVAXUSDT", "LTCUSDT",
    "DOTUSDT", "TRXUSDT", "SUIUSDT", "NEARUSDT", "APTUSDT",
    "ARBUSDT", "OPUSDT", "UNIUSDT", "BCHUSDT",
]

# (timeframe, period_ms, target_days)
TIMEFRAME_SPECS: list[tuple[str, int, int]] = [
    ("1h", 3_600_000, 1095),
    ("4h", 14_400_000, 1095),
    ("1d", 86_400_000, 1095),
    ("15m", 900_000, 730),
]

BINANCE_FAPI_KLINES_URL = "https://fapi.binance.com/fapi/v1/klines"
KLINE_LIMIT = 1000  # weight=5 per request (200 bars/weight vs 150 bars/weight at limit=1500)
WEIGHT_LIMIT_SOFT = 1500  # Binance USD-M limit is 2400/min -> >=900 headroom
LOCK_PATH = Path("/tmp/se-nextgen-backfill.lock")
DEFAULT_CHECKPOINT_PATH = Path("/home/deploy/Signal-engine/research/backfill_nextgen_checkpoint.json")


@dataclass(frozen=True)
class ValidatedCandle:
    timeframe: str
    open_ms: int
    close_ms: int
    open_str: str
    high_str: str
    low_str: str
    close_str: str
    volume_str: str


def build_klines_url(symbol: str, interval: str, start_ms: int, end_ms: int, limit: int = KLINE_LIMIT) -> str:
    return (
        f"{BINANCE_FAPI_KLINES_URL}"
        f"?symbol={symbol}&interval={interval}&startTime={start_ms}&endTime={end_ms}&limit={limit}"
    )


def parse_retry_after(headers: dict[str, str] | object, default_sec: int = 60) -> int:
    try:
        raw = headers.get("Retry-After", str(default_sec)) if hasattr(headers, "get") else str(default_sec)
        val = int(float(raw or default_sec))
        return max(1, val)
    except (TypeError, ValueError):
        return default_sec


def validate_kline(k: list, timeframe: str, period_ms: int, now_ms: int) -> ValidatedCandle | None:
    if not isinstance(k, (list, tuple)) or len(k) < 7:
        return None
    open_ms = int(k[0])
    close_ms = int(k[6])
    if close_ms >= now_ms:
        return None
    if open_ms % period_ms != 0:
        return None
    try:
        o, h, l, c, v = float(k[1]), float(k[2]), float(k[3]), float(k[4]), float(k[5])
    except (TypeError, ValueError):
        return None
    if min(o, h, l, c) <= 0.0 or v < 0.0:
        return None
    if h < max(o, c, l) or l > min(o, c, h):
        return None
    return ValidatedCandle(
        timeframe=timeframe,
        open_ms=open_ms,
        close_ms=close_ms,
        open_str=str(k[1]),
        high_str=str(k[2]),
        low_str=str(k[3]),
        close_str=str(k[4]),
        volume_str=str(k[5]),
    )


def fetch_klines_with_retry(
    symbol: str,
    interval: str,
    start_ms: int,
    end_ms: int,
    *,
    opener: Callable[..., object] = urllib.request.urlopen,
    sleep_fn: Callable[[float], None] = time.sleep,
    max_retries: int = 5,
) -> tuple[list[list], int]:
    url = build_klines_url(symbol, interval, start_ms, end_ms)
    req = urllib.request.Request(url, headers={"User-Agent": "signal-engine-nextgen-backfill/1.0"})
    for attempt in range(max_retries):
        try:
            with opener(req, timeout=20) as resp:
                used_weight = int(resp.headers.get("X-MBX-USED-WEIGHT-1M", "0") or "0")
                data = json.loads(resp.read().decode("utf-8"))
                return data, used_weight
        except urllib.error.HTTPError as e:
            if e.code in (418, 429):
                wait_sec = parse_retry_after(e.headers, default_sec=60) + 1
                print(f"[rate-limit] HTTP {e.code} on {symbol} {interval}; sleeping {wait_sec}s", flush=True)
                sleep_fn(wait_sec)
                continue
            if e.code >= 500 and attempt + 1 < max_retries:
                backoff = min(30, 2 ** attempt)
                print(f"[http-{e.code}] {symbol} {interval}; retrying in {backoff}s", flush=True)
                sleep_fn(backoff)
                continue
            raise
        except (urllib.error.URLError, TimeoutError, OSError) as e:
            if attempt + 1 < max_retries:
                backoff = min(30, 2 ** attempt)
                print(f"[net-err] {symbol} {interval}: {e}; retrying in {backoff}s", flush=True)
                sleep_fn(backoff)
                continue
            raise
    raise RuntimeError(f"Exhausted {max_retries} retries for {symbol} {interval} [{start_ms}, {end_ms}]")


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

    ok = avail_mb >= 1024.0 and mem_psi <= 10.0 and cpu_psi_60 <= 85.0
    return ok, {
        "avail_mb": round(avail_mb, 1),
        "mem_psi_avg10": mem_psi,
        "cpu_psi_avg60": cpu_psi_60,
    }


def load_checkpoint(path: Path) -> dict:
    if path.exists():
        return json.loads(path.read_text())
    return {"completed": {}, "cursors": {}, "stats": {"requests": 0, "inserted_or_updated": 0}}


def save_checkpoint(path: Path, state: dict) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(state, indent=2, sort_keys=True))
    tmp.replace(path)


def build_upsert_sql(symbol: str, candles: list[ValidatedCandle], source: str = "binance_usdm_backfill") -> str:
    if not candles:
        return ""
    values = []
    for c in candles:
        open_iso = datetime.fromtimestamp(c.open_ms / 1000, tz=timezone.utc).isoformat()
        close_iso = datetime.fromtimestamp(c.close_ms / 1000, tz=timezone.utc).isoformat()
        values.append(
            f"('{c.timeframe}', '{open_iso}'::timestamptz, '{close_iso}'::timestamptz, "
            f"{c.open_str}, {c.high_str}, {c.low_str}, {c.close_str}, {c.volume_str})"
        )
    chunk = ",\n".join(values)
    return f"""
WITH inst AS (
  SELECT id FROM instruments WHERE symbol = '{symbol}' AND provider = 'binance_usdm' AND enabled = true LIMIT 1
),
v(tf, ot, ct, o, h, l, c, vol) AS (
  VALUES {chunk}
),
up AS (
  INSERT INTO market_candles (instrument_id, timeframe, open_time, close_time, open, high, low, close, volume, is_complete, source)
  SELECT inst.id, v.tf, v.ot, v.ct, v.o, v.h, v.l, v.c, v.vol, true, '{source}'
  FROM inst CROSS JOIN v
  ON CONFLICT (instrument_id, timeframe, open_time) DO UPDATE
    SET open = EXCLUDED.open,
        high = EXCLUDED.high,
        low = EXCLUDED.low,
        close = EXCLUDED.close,
        volume = EXCLUDED.volume,
        close_time = EXCLUDED.close_time,
        is_complete = EXCLUDED.is_complete,
        source = EXCLUDED.source
  WHERE market_candles.is_complete = false
  RETURNING 1
)
SELECT count(*) FROM up;
"""


def psql_exec(sql: str) -> str:
    cmd = [
        "docker", "exec", "-i", "signal-engine-staging-postgres",
        "sh", "-c", 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -t -A -v ON_ERROR_STOP=1',
    ]
    res = subprocess.run(cmd, input=sql, text=True, capture_output=True, check=True)
    return res.stdout.strip()


def get_existing_bounds(symbol: str, tf: str) -> tuple[int | None, int | None, int]:
    sql = f"""
    SELECT COALESCE(EXTRACT(EPOCH FROM min(mc.open_time))::bigint * 1000, 0),
           COALESCE(EXTRACT(EPOCH FROM max(mc.open_time))::bigint * 1000, 0),
           count(mc.id)
    FROM market_candles mc
    JOIN instruments i ON i.id = mc.instrument_id
    WHERE i.symbol = '{symbol}' AND i.provider = 'binance_usdm' AND mc.timeframe = '{tf}';
    """
    out = psql_exec(sql)
    parts = out.split("|")
    min_ms = int(parts[0]) or None
    max_ms = int(parts[1]) or None
    cnt = int(parts[2])
    return min_ms, max_ms, cnt


def insert_candles(symbol: str, tf: str, period_ms: int, klines: list[list], now_ms: int) -> int:
    valid: list[ValidatedCandle] = []
    for k in klines:
        vc = validate_kline(k, tf, period_ms, now_ms)
        if vc is not None:
            valid.append(vc)
    if not valid:
        return 0
    written = 0
    for i in range(0, len(valid), 1000):
        sql = build_upsert_sql(symbol, valid[i:i + 1000])
        out = psql_exec(sql)
        written += int(out or "0")
    return written


def backfill_range(
    symbol: str,
    tf: str,
    period_ms: int,
    start_ms: int,
    end_ms: int,
    now_ms: int,
    checkpoint: dict,
    checkpoint_path: Path,
    cursor_key: str,
) -> int:
    if start_ms >= end_ms:
        return 0
    cur = int(checkpoint["cursors"].get(cursor_key, start_ms))
    if cur < start_ms:
        cur = start_ms
    total_written = 0
    while cur <= end_ms:
        klines, used_weight = fetch_klines_with_retry(symbol, tf, cur, end_ms)
        checkpoint["stats"]["requests"] = checkpoint["stats"].get("requests", 0) + 1
        if not klines:
            break
        written = insert_candles(symbol, tf, period_ms, klines, now_ms)
        total_written += written
        checkpoint["stats"]["inserted_or_updated"] = checkpoint["stats"].get("inserted_or_updated", 0) + written

        last_open_ms = int(klines[-1][0])
        next_cur = last_open_ms + period_ms
        if next_cur <= cur:
            break
        cur = next_cur
        checkpoint["cursors"][cursor_key] = cur
        save_checkpoint(checkpoint_path, checkpoint)

        if used_weight >= WEIGHT_LIMIT_SOFT:
            print(f"[throttle] weight={used_weight} >= {WEIGHT_LIMIT_SOFT}; sleeping 35s", flush=True)
            time.sleep(35)
        else:
            time.sleep(0.08)

        if len(klines) < KLINE_LIMIT:
            break
    return total_written


def run_backfill(timeframes_filter: list[str] | None, checkpoint_path: Path) -> int:
    lock_file = open(LOCK_PATH, "w")
    try:
        fcntl.flock(lock_file.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
    except BlockingIOError:
        print("Another backfill instance is already running.", file=sys.stderr)
        return 1

    ok, pre = check_preflight()
    print(f"[preflight] ok={ok} metrics={pre}", flush=True)
    if not ok:
        print("[preflight] Resource guard triggered; aborting.", file=sys.stderr)
        return 2

    checkpoint = load_checkpoint(checkpoint_path)
    now_ms = int(time.time() * 1000)

    specs = [s for s in TIMEFRAME_SPECS if not timeframes_filter or s[0] in timeframes_filter]
    for tf, period_ms, target_days in specs:
        target_start_ms = ((now_ms - target_days * 86_400_000) // period_ms) * period_ms
        print(f"=== Timeframe {tf} (target {target_days}d from {datetime.fromtimestamp(target_start_ms / 1000, tz=timezone.utc).strftime('%Y-%m-%d')}) ===", flush=True)
        for symbol in SYMBOLS:
            key = f"{symbol}:{tf}"
            if checkpoint["completed"].get(key):
                print(f"[skip] {key} already completed", flush=True)
                continue
            min_ms, max_ms, existing_cnt = get_existing_bounds(symbol, tf)
            written_total = 0
            if min_ms is None:
                written_total += backfill_range(symbol, tf, period_ms, target_start_ms, now_ms - period_ms, now_ms, checkpoint, checkpoint_path, f"{key}:full")
            else:
                if min_ms > target_start_ms + period_ms:
                    written_total += backfill_range(symbol, tf, period_ms, target_start_ms, min_ms - period_ms, now_ms, checkpoint, checkpoint_path, f"{key}:head")
                if max_ms is not None and max_ms < now_ms - (2 * period_ms):
                    written_total += backfill_range(symbol, tf, period_ms, max_ms + period_ms, now_ms - period_ms, now_ms, checkpoint, checkpoint_path, f"{key}:tail")

            checkpoint["completed"][key] = {
                "completed_at": datetime.now(timezone.utc).isoformat(),
                "written": written_total,
                "prior_bars": existing_cnt,
            }
            checkpoint["cursors"].pop(f"{key}:head", None)
            checkpoint["cursors"].pop(f"{key}:tail", None)
            checkpoint["cursors"].pop(f"{key}:full", None)
            save_checkpoint(checkpoint_path, checkpoint)
            print(f"[done] {key}: written={written_total} (prior={existing_cnt})", flush=True)
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="Next-Gen Crypto Historical Backfill")
    parser.add_argument("--timeframes", nargs="*", help="Subset of timeframes (e.g. 1h 4h 1d 15m)")
    parser.add_argument("--checkpoint", type=Path, default=DEFAULT_CHECKPOINT_PATH)
    args = parser.parse_args()
    return run_backfill(args.timeframes, args.checkpoint)


if __name__ == "__main__":
    raise SystemExit(main())
