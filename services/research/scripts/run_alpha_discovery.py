from __future__ import annotations

import json
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any

import pandas as pd

from signal_engine_research.catalog import load_parquet_candles
from signal_engine_research.validation import compute_dependence_stats
from signal_engine_research.vectorized_screening import (
    HYPOTHESIS_REGISTRY,
    benchmark_vectorized_vs_loop,
    generate_hypothesis_a_signals,
    generate_hypothesis_b_signals,
    generate_hypothesis_c_signals,
    run_vectorized_screen,
)


def fetch_binance_funding_audit(
    symbols: list[str],
    start_ms: int,
    end_ms: int,
    cache_path: Path,
) -> tuple[dict[str, pd.DataFrame], dict[str, Any]]:
    if cache_path.exists():
        cached = json.loads(cache_path.read_text(encoding="utf-8"))
        frames = {
            sym: pd.DataFrame(rows) if rows else pd.DataFrame(columns=["fundingTime", "fundingRate"])
            for sym, rows in cached["series"].items()
        }
        return frames, cached["audit"]

    series: dict[str, list[dict[str, Any]]] = {}
    audit_rows: dict[str, Any] = {}
    expected_intervals = max(1, (end_ms - start_ms) // (8 * 3_600_000))

    for sym in symbols:
        rows: list[dict[str, Any]] = []
        cursor = start_ms
        error_msg = None
        while cursor < end_ms:
            url = (
                f"https://fapi.binance.com/fapi/v1/fundingRate"
                f"?symbol={sym}&startTime={cursor}&endTime={end_ms}&limit=1000"
            )
            try:
                req = urllib.request.Request(url, headers={"User-Agent": "SignalEngineResearch/1.0"})
                with urllib.request.urlopen(req, timeout=10) as resp:
                    batch = json.loads(resp.read().decode("utf-8"))
            except (urllib.error.URLError, TimeoutError, ValueError) as exc:
                error_msg = str(exc)
                break
            if not batch:
                break
            for item in batch:
                rows.append(
                    {
                        "fundingTime": int(item["fundingTime"]),
                        "fundingRate": float(item["fundingRate"]),
                    }
                )
            last_t = int(batch[-1]["fundingTime"])
            if last_t <= cursor or len(batch) < 1000:
                break
            cursor = last_t + 1
            time.sleep(0.05)

        series[sym] = rows
        coverage_pct = round((len(rows) / expected_intervals) * 100.0, 2)
        audit_rows[sym] = {
            "count": len(rows),
            "expected": expected_intervals,
            "coveragePct": coverage_pct,
            "error": error_msg,
        }

    covered_symbols = sum(1 for v in audit_rows.values() if v["coveragePct"] >= 80.0)
    audit_summary = {
        "provider": "binance_usdm_public_fapi",
        "symbolsTotal": len(symbols),
        "symbolsCovered80Pct": covered_symbols,
        "sufficientData": covered_symbols >= 12,
        "perSymbol": audit_rows,
    }
    cache_path.write_text(
        json.dumps({"audit": audit_summary, "series": series}),
        encoding="utf-8",
    )
    frames = {
        sym: pd.DataFrame(rows) if rows else pd.DataFrame(columns=["fundingTime", "fundingRate"])
        for sym, rows in series.items()
    }
    return frames, audit_summary


def main() -> int:
    catalog_dir = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("/scratch/parquet_catalog/dataset_version=extended-crypto-19-v2")
    out_dir = Path(sys.argv[2]) if len(sys.argv) > 2 else Path("/scratch")

    t0 = time.perf_counter()
    df = load_parquet_candles(catalog_dir)
    load_s = round(time.perf_counter() - t0, 4)
    symbols = sorted(df["symbol"].unique().tolist())
    min_ms = int(df["open_ms"].min())
    max_ms = int(df["close_ms"].max())

    # Benchmark vectorized vs pure-Python loop on 1h partition
    bench_vec_vs_loop = benchmark_vectorized_vs_loop(
        df,
        generate_hypothesis_a_signals,
        HYPOTHESIS_REGISTRY["HYP-LIQUIDITY-SWEEP-REVERSAL"],
    )

    # Audit Binance USD-M historical funding rates
    funding_frames, funding_audit = fetch_binance_funding_audit(
        symbols,
        min_ms,
        max_ms,
        out_dir / "binance_funding_cache.json",
    )

    experiments = [
        ("HYP-LIQUIDITY-SWEEP-REVERSAL", generate_hypothesis_a_signals, None),
        ("HYP-VOLATILITY-COMPRESSION-EXPANSION", generate_hypothesis_b_signals, None),
        ("HYP-FUNDING-PRICE-CONFIRMATION", generate_hypothesis_c_signals, funding_frames if funding_audit["sufficientData"] else None),
    ]

    results: list[dict[str, Any]] = []
    surviving_candidates: list[dict[str, Any]] = []

    for hyp_id, sig_fn, extra in experiments:
        manifest = HYPOTHESIS_REGISTRY[hyp_id]
        if hyp_id == "HYP-FUNDING-PRICE-CONFIRMATION" and not funding_audit["sufficientData"]:
            results.append(
                {
                    "hypothesisId": hyp_id,
                    "status": "INSUFFICIENT_DATA",
                    "authoritative": False,
                    "totalTrades": 0,
                    "reason": f"Funding coverage insufficient ({funding_audit['symbolsCovered80Pct']}/{funding_audit['symbolsTotal']} symbols >=80%).",
                }
            )
            continue

        # Run BOTH, LONG, SHORT, and 4h diagnostic
        variants = [
            ("1h_BOTH", manifest.model_copy(update={"timeframe": "1h", "direction": "BOTH"})),
            ("1h_LONG", manifest.model_copy(update={"timeframe": "1h", "direction": "LONG"})),
            ("1h_SHORT", manifest.model_copy(update={"timeframe": "1h", "direction": "SHORT"})),
            ("4h_BOTH", manifest.model_copy(update={"timeframe": "4h", "direction": "BOTH"})),
        ]
        variant_summaries = []
        for label, var_manifest in variants:
            res = run_vectorized_screen(df, sig_fn, var_manifest, extra_data=extra)
            dep = compute_dependence_stats(
                net_rs=[t["netR"] for t in res["trades"]],
                entry_timestamps=[t["entryTimestamp"] for t in res["trades"]],
                event_keys=[f"{t['symbol']}:{t['timeframe']}:{t['entryTimestamp']}" for t in res["trades"]],
                experiments_tested=3,
            )
            summary = {k: v for k, v in res.items() if k != "trades"}
            summary["variant"] = label
            summary["dependence"] = dep
            variant_summaries.append(summary)

            # Candidate passes pre-screen if trades >= 40, PF > 1.0, and OOS PF > 1.0
            if res["totalTrades"] >= 40 and res["profitFactor"] > 1.0 and res["oosPf"] > 1.0:
                surviving_candidates.append(
                    {
                        "hypothesisId": hyp_id,
                        "variant": label,
                        "timeframe": var_manifest.timeframe,
                        "direction": var_manifest.direction,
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

        results.append(
            {
                "hypothesisId": hyp_id,
                "status": "SCREENED",
                "authoritative": False,
                "variants": variant_summaries,
            }
        )

    report = {
        "catalogLoadSeconds": load_s,
        "totalRows": int(len(df)),
        "vectorizedVsLoopBenchmark": bench_vec_vs_loop,
        "fundingAudit": {k: v for k, v in funding_audit.items() if k != "perSymbol"},
        "experiments": results,
        "survivingCandidateCount": len(surviving_candidates),
        "survivingCandidatesSummary": [
            {
                "hypothesisId": c["hypothesisId"],
                "variant": c["variant"],
                "totalTrades": c["summary"]["totalTrades"],
                "profitFactor": c["summary"]["profitFactor"],
                "oosPf": c["summary"]["oosPf"],
                "avgNetR": c["summary"]["avgNetR"],
            }
            for c in surviving_candidates
        ],
    }
    (out_dir / "alpha_discovery_pre_screen.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
    (out_dir / "surviving_candidates.json").write_text(json.dumps(surviving_candidates), encoding="utf-8")
    print(json.dumps(report, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
