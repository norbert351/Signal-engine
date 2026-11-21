#!/usr/bin/env python3
"""Run pre-registered Advanced Market Behaviour research pre-screening across 304,304 Parquet candles."""

from __future__ import annotations

import json
import sys
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd

from signal_engine_research.catalog import load_parquet_candles
from signal_engine_research.validation import compute_dependence_stats
from signal_engine_research.vectorized_screening.advanced_hypotheses import (
    ADVANCED_HYPOTHESIS_REGISTRY,
    generate_mb_crossmarket_01,
    generate_mb_derivatives_01,
    generate_mb_liquidity_01,
    generate_mb_liquidity_02,
    generate_mb_volatility_01,
    generate_mb_volatility_02,
)
from signal_engine_research.vectorized_screening.features import atr
from signal_engine_research.vectorized_screening.screener import run_vectorized_screen

MAJOR_SYMBOLS = {"BTCUSDT", "ETHUSDT"}
LARGE_CAP_SYMBOLS = {"SOLUSDT", "BNBUSDT", "XRPUSDT", "ADAUSDT", "DOGEUSDT", "AVAXUSDT", "LINKUSDT", "LTCUSDT", "BCHUSDT"}


def _tier_of(sym: str) -> str:
    if sym in MAJOR_SYMBOLS:
        return "MAJOR_BTC_ETH"
    if sym in LARGE_CAP_SYMBOLS:
        return "LARGE_CAP_ALT"
    return "MID_HIGHVOL_ALT"


def _pf(arr: np.ndarray) -> float:
    if len(arr) == 0:
        return 0.0
    gp = float(arr[arr > 0].sum())
    gl = float(np.abs(arr[arr < 0]).sum())
    if gl == 0.0:
        return 999.0 if gp > 0 else 0.0
    return round(gp / gl, 4)


def _breakdown(trades: list[dict[str, Any]]) -> dict[str, Any]:
    if not trades:
        return {"byTier": {}, "bySymbol": {}, "positiveSymbols": 0, "totalSymbols": 0}
    df_t = pd.DataFrame(trades)
    df_t["tier"] = df_t["symbol"].map(_tier_of)
    by_tier = {}
    for tier, g in df_t.groupby("tier"):
        rs = g["netR"].to_numpy(dtype=np.float64)
        by_tier[str(tier)] = {
            "trades": int(len(rs)),
            "pf": _pf(rs),
            "avgNetR": round(float(rs.mean()), 4),
            "winRate": round(float((rs > 0).mean()), 4),
        }
    by_sym = {}
    pos_syms = 0
    for sym, g in df_t.groupby("symbol"):
        rs = g["netR"].to_numpy(dtype=np.float64)
        pf_val = _pf(rs)
        if pf_val > 1.0:
            pos_syms += 1
        by_sym[str(sym)] = {"trades": int(len(rs)), "pf": pf_val, "avgNetR": round(float(rs.mean()), 4)}
    return {
        "byTier": by_tier,
        "bySymbol": by_sym,
        "positiveSymbols": pos_syms,
        "totalSymbols": len(by_sym),
    }


def _build_btc_context(df: pd.DataFrame, timeframe: str) -> dict[str, pd.DataFrame]:
    btc = df[(df["symbol"] == "BTCUSDT") & (df["timeframe"] == timeframe)].sort_values("close_ms").reset_index(drop=True)
    if btc.empty:
        return {}
    btc_close = btc["close"].astype(float)
    btc_atr = atr(btc, 14)
    btc["btc_ret_24"] = btc_close.pct_change(24)
    btc["btc_calm"] = btc["btc_ret_24"].abs() < (2.0 * (btc_atr / btc_close))
    ctx = btc[["close_ms", "btc_ret_24", "btc_calm"]].copy()
    return {str(s): ctx for s in df["symbol"].unique() if s != "BTCUSDT"}


def main() -> int:
    catalog_dir = Path(
        sys.argv[1]
        if len(sys.argv) > 1
        else "/home/deploy/.gemini/antigravity-cli/brain/9a3de71a-4dbc-400b-92c5-43953cbe9c3a/scratch/parquet_catalog/dataset_version=extended-crypto-19-v2"
    )
    funding_cache = Path(
        sys.argv[2]
        if len(sys.argv) > 2
        else "/home/deploy/.gemini/antigravity-cli/brain/9a3de71a-4dbc-400b-92c5-43953cbe9c3a/scratch/binance_funding_cache.json"
    )
    out_dir = Path(
        sys.argv[3]
        if len(sys.argv) > 3
        else "/home/deploy/.gemini/antigravity-cli/brain/25402dcb-1514-43d8-a627-2b11510b600a/scratch"
    )
    out_dir.mkdir(parents=True, exist_ok=True)

    df = load_parquet_candles(catalog_dir)
    fc = json.loads(funding_cache.read_text(encoding="utf-8"))
    funding_frames = {
        sym: pd.DataFrame(rows) if rows else pd.DataFrame(columns=["fundingTime", "fundingRate"])
        for sym, rows in fc["series"].items()
    }
    btc_1h = _build_btc_context(df, "1h")
    btc_4h = _build_btc_context(df, "4h")

    specs = [
        ("MB-LIQUIDITY-01", generate_mb_liquidity_01, [("1h_BOTH", "1h", "BOTH", None), ("1h_LONG", "1h", "LONG", None), ("1h_SHORT", "1h", "SHORT", None), ("4h_BOTH", "4h", "BOTH", None)]),
        ("MB-LIQUIDITY-02", generate_mb_liquidity_02, [("1h_BOTH", "1h", "BOTH", None), ("1h_LONG", "1h", "LONG", None), ("1h_SHORT", "1h", "SHORT", None), ("4h_BOTH", "4h", "BOTH", None)]),
        ("MB-VOLATILITY-01", generate_mb_volatility_01, [("1h_BOTH", "1h", "BOTH", None), ("1h_LONG", "1h", "LONG", None), ("1h_SHORT", "1h", "SHORT", None), ("4h_BOTH", "4h", "BOTH", None)]),
        ("MB-VOLATILITY-02", generate_mb_volatility_02, [("1h_BOTH", "1h", "BOTH", None), ("1h_LONG", "1h", "LONG", None), ("1h_SHORT", "1h", "SHORT", None), ("4h_BOTH", "4h", "BOTH", None)]),
        ("MB-DERIVATIVES-01", generate_mb_derivatives_01, [("1h_LONG", "1h", "LONG", funding_frames), ("4h_LONG", "4h", "LONG", funding_frames)]),
        ("MB-CROSSMARKET-01", generate_mb_crossmarket_01, [("1h_LONG", "1h", "LONG", btc_1h), ("4h_LONG", "4h", "LONG", btc_4h)]),
    ]

    results: list[dict[str, Any]] = []
    candidates: list[dict[str, Any]] = []
    all_variants_flat: list[dict[str, Any]] = []

    for hyp_id, fn, variants in specs:
        manifest = ADVANCED_HYPOTHESIS_REGISTRY[hyp_id]
        var_list = []
        for label, tf, d, extra in variants:
            vm = manifest.model_copy(update={"timeframe": tf, "direction": d})
            res = run_vectorized_screen(df, fn, vm, extra_data=extra)
            dep = compute_dependence_stats(
                net_rs=[t["netR"] for t in res["trades"]],
                entry_timestamps=[t["entryTimestamp"] for t in res["trades"]],
                event_keys=[f"{t['symbol']}:{t['timeframe']}:{t['entryTimestamp']}" for t in res["trades"]],
                experiments_tested=6,
            )
            bd = _breakdown(res["trades"])
            # Cost sensitivity at 0, 10, 30 bps
            cost_sens = {}
            for cbps in (0.0, 10.0, 20.0, 30.0):
                vm_c = vm.model_copy(update={"cost_bps": cbps})
                rc = run_vectorized_screen(df, fn, vm_c, extra_data=extra) if cbps != 20.0 else res
                cost_sens[f"{int(cbps)}bps"] = {"pf": rc["profitFactor"], "oosPf": rc["oosPf"], "avgNetR": rc["avgNetR"]}

            summary = {k: v for k, v in res.items() if k != "trades"}
            summary["variant"] = label
            summary["hypothesisId"] = hyp_id
            summary["dependence"] = dep
            summary["breakdown"] = bd
            summary["costSensitivity"] = cost_sens
            var_list.append(summary)
            all_variants_flat.append(summary)

            if res["totalTrades"] >= 60 and res["profitFactor"] > 1.0 and res["oosPf"] > 1.0:
                candidates.append(
                    {
                        "hypothesisId": hyp_id,
                        "variant": label,
                        "timeframe": tf,
                        "direction": d,
                        "maxHoldBars": vm.max_hold_bars,
                        "summary": summary,
                        "signals": [
                            {
                                "symbol": t["symbol"],
                                "timeframe": t["timeframe"],
                                "direction": t["direction"],
                                "evaluatedAt": t["entryTimestamp"],
                                "entry": t["entry"],
                                "stopLoss": t["stopLoss"],
                                "target": t["target"],
                            }
                            for t in res["trades"]
                        ],
                    }
                )
        results.append({"hypothesisId": hyp_id, "variants": var_list})

    # Also export top-2 variants (even if below 1.0) so we can audit the best candidate in outcome-v3 if 0 survive
    ranked = sorted(
        [v for v in all_variants_flat if v["totalTrades"] >= 60],
        key=lambda x: (x["oosPf"], x["profitFactor"]),
        reverse=True,
    )
    report = {
        "authoritative": False,
        "hypothesesTested": 6,
        "bonferroniAlpha": round(0.05 / 6, 6),
        "survivingCandidateCount": len(candidates),
        "topRankedVariants": [
            {
                "hypothesisId": v["hypothesisId"],
                "variant": v["variant"],
                "totalTrades": v["totalTrades"],
                "profitFactor": v["profitFactor"],
                "oosPf": v["oosPf"],
                "avgNetR": v["avgNetR"],
                "maxDrawdownR": v["maxDrawdownR"],
                "nEff": v["dependence"]["effectiveSampleSize"],
            }
            for v in ranked[:5]
        ],
        "experiments": results,
    }
    (out_dir / "advanced_pre_screen_report.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
    (out_dir / "surviving_candidates.json").write_text(json.dumps(candidates), encoding="utf-8")
    print(json.dumps({k: v for k, v in report.items() if k != "experiments"}, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
