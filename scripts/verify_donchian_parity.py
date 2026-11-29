#!/usr/bin/env python3
"""
Deterministic TypeScript / Python Parity Runner for NX-SWING-1D-DONCHIAN-TREND-V1 (v1.0.0, 6c454019d7daddf2).
Executes BOTH:
  1. Python reference (scripts/run_nextgen_backtests.py)
  2. TypeScript core (packages/core/dist/donchian-swing.js via Node.js)
against:
  A) Shared parity fixtures (research/crypto_next_generation/fixtures/donchian_parity_fixtures.json)
  B) Full 19-symbol x 1,095-bar historical daily dataset from signal_engine_staging.
Reports every mismatch without suppression and writes:
  research/crypto_next_generation/donchian_parity_report.json
"""
from __future__ import annotations

import json
import math
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
import freeze_nextgen_specs as fs
import run_nextgen_backtests as rb

FIXTURES_PATH = ROOT / "research" / "crypto_next_generation" / "fixtures" / "donchian_parity_fixtures.json"
REPORT_PATH = ROOT / "research" / "crypto_next_generation" / "donchian_parity_report.json"

FLOAT_TOL_ABS = 1e-10
FLOAT_TOL_REL = 1e-10


def sanitize_for_py(raw_bars: list[dict]) -> list[rb.Bar]:
    seen = set()
    valid: list[rb.Bar] = []
    for b in sorted(raw_bars, key=lambda x: x["openTime"]):
        if b.get("complete") is False:
            continue
        o, h, l, c = float(b["open"]), float(b["high"]), float(b["low"]), float(b["close"])
        v = float(b.get("volume", 0.0))
        if min(o, h, l, c) <= 0 or v < 0 or h < max(o, c, l) or l > min(o, c, h):
            continue
        if b["openTime"] in seen:
            continue
        seen.add(b["openTime"])
        valid.append(rb.Bar(int(b["openTime"]), o, h, l, c, v))
    return valid


def py_trade_to_dict(t: rb.Trade, bars: list[rb.Bar]) -> dict[str, Any]:
    # Reconstruct signalTime = bar immediately preceding entryTime
    entry_idx = next(i for i, b in enumerate(bars) if b.open_ms == t.entry_ms)
    sig_ms = bars[entry_idx - 1].open_ms
    return {
        "symbol": t.symbol,
        "direction": t.direction,
        "signalTime": sig_ms,
        "entryTime": t.entry_ms,
        "exitTime": t.exit_ms,
        "entryPrice": t.entry_price,
        "stopLoss": t.sl_price,
        "takeProfit": t.tp_price,
        "stopDistancePct": t.stop_pct,
        "holdBars": t.hold_bars,
        "grossR": t.gross_r,
        "netR20bps": rb.net_r_for_cost(t, 20.0, 1.0),
        "netR30bps": rb.net_r_for_cost(t, 30.0, 1.0),
        "exitReason": t.exit_reason,
        "split": t.split,
    }


def run_ts_eval(payload: dict[str, Any]) -> dict[str, Any]:
    node_script = """
import { evaluateDonchianSymbol, evaluateDonchianPortfolio } from './packages/core/dist/donchian-swing.js';
import fs from 'node:fs';
const input = JSON.parse(fs.readFileSync(0, 'utf8'));
const singleResults = {};
for (const c of input.singleSymbolCases) {
  const res = evaluateDonchianSymbol(c.symbol, c.bars, 1.0);
  singleResults[c.id] = {
    trades: res.trades,
    rejections: res.rejections,
    acceptedBarsCount: res.acceptedBars.length
  };
}
const portSymResults = Object.entries(input.portfolioSymbols).map(([sym, bars]) => evaluateDonchianSymbol(sym, bars, 1.0));
const portRes = evaluateDonchianPortfolio(portSymResults);
process.stdout.write(JSON.stringify({ singleResults, portfolio: portRes }));
"""
    res = subprocess.run(
        ["node", "--input-type=module", "-e", node_script],
        input=json.dumps(payload),
        text=True,
        capture_output=True,
        cwd=str(ROOT),
        check=True,
    )
    return json.loads(res.stdout)


def compare_trade_lists(scope_id: str, py_trades: list[dict], ts_trades: list[dict]) -> list[dict[str, Any]]:
    mismatches: list[dict[str, Any]] = []
    if len(py_trades) != len(ts_trades):
        mismatches.append({
            "fixtureId": scope_id,
            "symbol": "ALL",
            "timestamp": 0,
            "field": "tradeCount",
            "python": len(py_trades),
            "typescript": len(ts_trades),
            "absDiff": abs(len(py_trades) - len(ts_trades)),
            "relDiff": None,
            "likelyCause": "Signal or filter divergence",
        })
        return mismatches

    exact_fields = ("symbol", "direction", "signalTime", "entryTime", "exitTime", "holdBars", "exitReason", "split")
    float_fields = ("entryPrice", "stopLoss", "takeProfit", "stopDistancePct", "grossR", "netR20bps", "netR30bps")

    for py_t, ts_t in zip(py_trades, ts_trades):
        for f in exact_fields:
            if py_t[f] != ts_t[f]:
                mismatches.append({
                    "fixtureId": scope_id,
                    "symbol": py_t["symbol"],
                    "timestamp": py_t["entryTime"],
                    "field": f,
                    "python": py_t[f],
                    "typescript": ts_t[f],
                    "absDiff": None,
                    "relDiff": None,
                    "likelyCause": f"Exact mismatch on {f}",
                })
        for f in float_fields:
            pv, tv = float(py_t[f]), float(ts_t[f])
            abs_d = abs(pv - tv)
            rel_d = abs_d / max(abs(pv), 1e-12)
            if abs_d > FLOAT_TOL_ABS and rel_d > FLOAT_TOL_REL:
                mismatches.append({
                    "fixtureId": scope_id,
                    "symbol": py_t["symbol"],
                    "timestamp": py_t["entryTime"],
                    "field": f,
                    "python": pv,
                    "typescript": tv,
                    "absDiff": abs_d,
                    "relDiff": rel_d,
                    "likelyCause": "Floating-point or formula divergence",
                })
    return mismatches


def main() -> int:
    fixtures = json.loads(FIXTURES_PATH.read_text())

    # 1. Fixture parity
    ts_fix_out = run_ts_eval({
        "singleSymbolCases": fixtures["singleSymbolCases"],
        "portfolioSymbols": fixtures["portfolioCase"]["symbols"],
    })

    fixture_mismatches: list[dict] = []
    fixture_summaries: list[dict] = []
    for c in fixtures["singleSymbolCases"]:
        bars = sanitize_for_py(c["bars"])
        py_raw = rb.evaluate_symbol_strategy("NX-SWING-1D-DONCHIAN-TREND-V1", c["symbol"], "1d", bars, bars, "1d", {}, 1.0)
        py_dicts = [py_trade_to_dict(t, bars) for t in py_raw]
        ts_dicts = ts_fix_out["singleResults"][c["id"]]["trades"]
        mm = compare_trade_lists(c["id"], py_dicts, ts_dicts)
        fixture_mismatches.extend(mm)
        fixture_summaries.append({
            "fixtureId": c["id"],
            "symbol": c["symbol"],
            "pyTrades": len(py_dicts),
            "tsTrades": len(ts_dicts),
            "mismatches": len(mm),
        })

    # Portfolio fixture
    py_port_raw: list[rb.Trade] = []
    port_bars_map: dict[str, list[rb.Bar]] = {}
    for sym, raw_b in fixtures["portfolioCase"]["symbols"].items():
        bars = sanitize_for_py(raw_b)
        port_bars_map[sym] = bars
        py_port_raw.extend(rb.evaluate_symbol_strategy("NX-SWING-1D-DONCHIAN-TREND-V1", sym, "1d", bars, bars, "1d", {}, 1.0))
    py_port_cap = rb.apply_portfolio_caps(py_port_raw, 5, 2)
    py_port_dicts = [py_trade_to_dict(t, port_bars_map[t.symbol]) for t in py_port_cap]
    ts_port_dicts = ts_fix_out["portfolio"]["cappedTrades"]
    port_mm = compare_trade_lists(fixtures["portfolioCase"]["id"], py_port_dicts, ts_port_dicts)
    fixture_mismatches.extend(port_mm)
    fixture_summaries.append({
        "fixtureId": fixtures["portfolioCase"]["id"],
        "symbol": "PORTFOLIO_9_SYMBOLS",
        "pyTrades": len(py_port_dicts),
        "tsTrades": len(ts_port_dicts),
        "mismatches": len(port_mm),
    })

    # 2. Full 19-symbol historical parity
    hist_bars_by_sym: dict[str, list[rb.Bar]] = {}
    ts_hist_input: dict[str, list[dict]] = {}
    py_hist_raw: list[rb.Trade] = []
    for sym in fs.VERIFIED_SYMBOLS:
        bars = rb.load_candles(sym, "1d")
        hist_bars_by_sym[sym] = bars
        ts_hist_input[sym] = [
            {
                "openTime": b.open_ms,
                "open": b.open,
                "high": b.high,
                "low": b.low,
                "close": b.close,
                "volume": b.volume,
                "complete": True,
            }
            for b in bars
        ]
        py_hist_raw.extend(rb.evaluate_symbol_strategy("NX-SWING-1D-DONCHIAN-TREND-V1", sym, "1d", bars, bars, "1d", {}, 1.0))

    py_hist_cap = rb.apply_portfolio_caps(py_hist_raw, 5, 2)
    py_hist_raw_dicts = [py_trade_to_dict(t, hist_bars_by_sym[t.symbol]) for t in sorted(py_hist_raw, key=lambda x: (x.entry_ms, x.symbol))]
    py_hist_cap_dicts = [py_trade_to_dict(t, hist_bars_by_sym[t.symbol]) for t in py_hist_cap]

    ts_hist_out = run_ts_eval({"singleSymbolCases": [], "portfolioSymbols": ts_hist_input})
    ts_hist_raw_dicts = sorted(ts_hist_out["portfolio"]["rawTrades"], key=lambda x: (x["entryTime"], x["symbol"]))
    ts_hist_cap_dicts = ts_hist_out["portfolio"]["cappedTrades"]

    hist_raw_mm = compare_trade_lists("HISTORICAL_19_RAW", py_hist_raw_dicts, ts_hist_raw_dicts)
    hist_cap_mm = compare_trade_lists("HISTORICAL_19_CAPPED", py_hist_cap_dicts, ts_hist_cap_dicts)

    ts_sum = ts_hist_out["portfolio"]["summary"]
    py_dep = rb.cluster_dependence_and_ci(py_hist_cap, 20.0)
    py_r20 = [rb.net_r_for_cost(t, 20.0) for t in py_hist_cap]
    py_r30 = [rb.net_r_for_cost(t, 30.0) for t in py_hist_cap]

    report = {
        "strategyId": "NX-SWING-1D-DONCHIAN-TREND-V1",
        "strategyVersion": "1.0.0",
        "configHash": "6c454019d7daddf2",
        "fixtureVersion": fixtures["schemaVersion"],
        "verifiedAt": datetime.now(timezone.utc).isoformat(),
        "tolerances": {"abs": FLOAT_TOL_ABS, "rel": FLOAT_TOL_REL},
        "fixtureParity": {
            "cases": len(fixture_summaries),
            "mismatchCount": len(fixture_mismatches),
            "summaries": fixture_summaries,
            "mismatches": fixture_mismatches,
        },
        "historicalParity": {
            "symbols": len(fs.VERIFIED_SYMBOLS),
            "barsPerSymbol": len(hist_bars_by_sym["BTCUSDT"]),
            "pythonSummary": {
                "rawCount": len(py_hist_raw),
                "cappedCount": len(py_hist_cap),
                "trainCount": sum(1 for t in py_hist_cap if t.split == "TRAIN"),
                "valCount": sum(1 for t in py_hist_cap if t.split == "VAL"),
                "oosCount": sum(1 for t in py_hist_cap if t.split == "OOS"),
                "clusters": py_dep["clusters"],
                "effectiveSampleSize": py_dep["n_eff"],
                "netPf20bps": round(rb.profit_factor(py_r20), 6),
                "netPf30bps": round(rb.profit_factor(py_r30), 6),
                "maxDrawdown20bpsPct": round(rb.max_drawdown_pct(py_r20), 4),
            },
            "typescriptSummary": ts_sum,
            "rawMismatchCount": len(hist_raw_mm),
            "cappedMismatchCount": len(hist_cap_mm),
            "mismatches": hist_raw_mm + hist_cap_mm,
        },
        "verdict": "PASS" if (len(fixture_mismatches) == 0 and len(hist_raw_mm) == 0 and len(hist_cap_mm) == 0) else "FAIL",
    }

    REPORT_PATH.write_text(json.dumps(report, indent=2) + "\n")
    print(
        f"PARITY VERDICT={report['verdict']} | "
        f"fixture_mismatches={len(fixture_mismatches)} | "
        f"hist_raw_mm={len(hist_raw_mm)} ({len(py_hist_raw)} vs {ts_sum['rawCount']}) | "
        f"hist_cap_mm={len(hist_cap_mm)} ({len(py_hist_cap)} vs {ts_sum['cappedCount']})"
    )
    return 0 if report["verdict"] == "PASS" else 1


if __name__ == "__main__":
    raise SystemExit(main())
