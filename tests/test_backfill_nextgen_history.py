from __future__ import annotations

import json
import sys
import tempfile
import unittest
import urllib.error
from email.message import Message
from io import BytesIO
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import backfill_nextgen_history as bf


class _FakeResponse:
    def __init__(self, payload: list, headers: dict[str, str] | None = None):
        self._body = json.dumps(payload).encode("utf-8")
        self.headers = headers or {}

    def read(self) -> bytes:
        return self._body

    def __enter__(self):
        return self

    def __exit__(self, *args):
        return False


class BackfillNextgenHistoryTests(unittest.TestCase):
    def test_symbols_cover_19_and_exclude_tonusdt(self):
        self.assertEqual(len(bf.SYMBOLS), 19)
        self.assertNotIn("TONUSDT", bf.SYMBOLS)
        self.assertEqual([tf for tf, _, _ in bf.TIMEFRAME_SPECS], ["1h", "4h", "1d", "15m"])

    def test_validate_kline_checks_alignment_and_ohlc(self):
        now_ms = 1_800_000_000_000
        period_ms = 3_600_000
        aligned_open = (1_799_000_000_000 // period_ms) * period_ms
        good = [aligned_open, "100.0", "105.0", "99.0", "102.0", "500.0", aligned_open + period_ms - 1]
        self.assertIsNotNone(bf.validate_kline(good, "1h", period_ms, now_ms))

        unaligned = [aligned_open + 1000, "100.0", "105.0", "99.0", "102.0", "500.0", aligned_open + period_ms - 1]
        self.assertIsNone(bf.validate_kline(unaligned, "1h", period_ms, now_ms))

        incomplete = [aligned_open, "100.0", "105.0", "99.0", "102.0", "500.0", now_ms]
        self.assertIsNone(bf.validate_kline(incomplete, "1h", period_ms, now_ms))

        bad_ohlc = [aligned_open, "100.0", "101.0", "99.0", "102.0", "500.0", aligned_open + period_ms - 1]
        self.assertIsNone(bf.validate_kline(bad_ohlc, "1h", period_ms, now_ms))

    def test_fetch_klines_with_retry_handles_429_retry_after(self):
        calls = {"n": 0}
        sleeps: list[float] = []

        def fake_opener(req, timeout=20):
            calls["n"] += 1
            if calls["n"] == 1:
                hdrs = Message()
                hdrs["Retry-After"] = "7"
                raise urllib.error.HTTPError(req.full_url, 429, "Too Many Requests", hdrs, BytesIO(b""))
            return _FakeResponse([[3600000, "1", "2", "1", "2", "10", 7199999]], {"X-MBX-USED-WEIGHT-1M": "125"})

        data, weight = bf.fetch_klines_with_retry(
            "BTCUSDT", "1h", 3600000, 7200000, opener=fake_opener, sleep_fn=sleeps.append
        )
        self.assertEqual(calls["n"], 2)
        self.assertEqual(sleeps, [8])
        self.assertEqual(weight, 125)
        self.assertEqual(len(data), 1)

    def test_checkpoint_roundtrip(self):
        with tempfile.TemporaryDirectory() as td:
            cp_path = Path(td) / "cp.json"
            state = bf.load_checkpoint(cp_path)
            self.assertEqual(state["completed"], {})
            state["cursors"]["BTCUSDT:1h:head"] = 1700000000000
            bf.save_checkpoint(cp_path, state)
            loaded = bf.load_checkpoint(cp_path)
            self.assertEqual(loaded["cursors"]["BTCUSDT:1h:head"], 1700000000000)

    def test_build_upsert_sql_is_idempotent(self):
        candle = bf.ValidatedCandle("1h", 1_700_000_400_000, 1_700_003_999_999, "100", "101", "99", "100.5", "123")
        sql = bf.build_upsert_sql("BTCUSDT", [candle])
        self.assertIn("ON CONFLICT (instrument_id, timeframe, open_time) DO UPDATE", sql)
        self.assertIn("WHERE market_candles.is_complete = false", sql)
        self.assertIn("AND enabled = true", sql)


if __name__ == "__main__":
    unittest.main()
