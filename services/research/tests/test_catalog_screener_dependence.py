from pathlib import Path
import json
import pytest
import pandas as pd

from signal_engine_research.screener import screen_ema_pullback_vectorized
from signal_engine_research.validation import compute_dependence_stats
from signal_engine_research.catalog import (
    convert_json_to_parquet,
    load_parquet_candles,
    verify_parquet_roundtrip,
)


def test_vectorized_screener_runs_non_authoritative():
    t0 = 1_700_000_000_000
    rows = []
    px = 100.0
    for i in range(150):
        step = -0.3 if i % 5 != 0 else 0.6
        o = px
        c = px + step
        h = max(o, c) + 0.4
        l = min(o, c) - 0.4
        rows.append({"open_ms": t0 + i * 3_600_000, "close_ms": t0 + i * 3_600_000 + 3_599_999, "open": o, "high": h, "low": l, "close": c, "volume": 1000.0})
        px = c
    res = screen_ema_pullback_vectorized(pd.DataFrame(rows), direction="SHORT")
    assert res["authoritative"] is False
    assert "trades" in res


def test_python_dependence_stats_parity():
    net_rs = [1.2 if (i // 5) % 2 == 0 else -0.8 for i in range(50)]
    ts = [1_700_000_000_000 + (i // 5) * 8 * 3_600_000 for i in range(50)]
    evts = [f"evt-{i}" for i in range(50)]
    dep = compute_dependence_stats(net_rs, ts, evts, experiments_tested=5)
    assert dep["rawTradeCount"] == 50
    assert dep["uniqueClusterCount"] == 10
    assert dep["effectiveSampleSize"] < 50
    assert abs(dep["bonferroniAlpha"] - 0.01) < 1e-6


def test_parquet_catalog_roundtrip(tmp_path: Path):
    pytest.importorskip("pyarrow")
    src = tmp_path / "sample.json"
    rows = [
        {"symbol": "BTCUSDT", "timeframe": "1h", "open_ms": 1000, "close_ms": 2000, "open": 100.0, "high": 101.0, "low": 99.0, "close": 100.5, "volume": 10.0},
        {"symbol": "ETHUSDT", "timeframe": "1h", "open_ms": 1000, "close_ms": 2000, "open": 50.0, "high": 51.0, "low": 49.0, "close": 50.2, "volume": 20.0},
    ]
    src.write_text(json.dumps(rows), encoding="utf-8")
    manifest = convert_json_to_parquet(src, tmp_path / "catalog", "sample-v1")
    assert manifest["totalRows"] == 2
    rt = verify_parquet_roundtrip(src, Path(manifest["parquetPath"]))
    assert rt["valid"] is True
    btc = load_parquet_candles(Path(manifest["parquetPath"]), symbol="BTCUSDT")
    assert len(btc) == 1
