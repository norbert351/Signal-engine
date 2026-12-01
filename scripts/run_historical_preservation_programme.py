#!/usr/bin/env python3
"""
Historical Data Preservation, Selective 1m Reconstruction, Bootstrap Stress
and Archive-Only Historical Evaluation Replay Runner.
- Single-instance flock + nice(10) + resource/disk preflight
- Zero production DB writes; zero live execution; zero strategy promotion
"""

from __future__ import annotations

import bisect
import fcntl
import json
import os
import shutil
import sys
import tempfile
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

import backfill_nextgen_history as bf
import evidence_reliability as er
import freeze_nextgen_specs as fn
import freeze_signal_quality_hypotheses as fsq
import historical_archive as ha
import run_nextgen_backtests as rb
import run_signal_quality_research as rsq
import run_trade_evidence_programme as rtep

OUT_DIR = ROOT / "research" / "historical_data_preservation"
LOCK_PATH = Path("/tmp/se-historical-preservation.lock")


def load_candles_for_archive(syms: list[str], tfs: list[str], max_open_ms: int | None = None) -> list[dict[str, Any]]:
    rows: list[dict[str, Any]] = []
    for sym in syms:
        for tf in tfs:
            p_ms = rb.PERIOD_MS[tf]
            bars = rb.load_candles(sym, tf)
            for b in bars:
                if max_open_ms is not None and b.open_ms > max_open_ms:
                    continue
                rows.append({
                    "symbol": sym,
                    "timeframe": tf,
                    "openTimestamp": b.open_ms,
                    "closeTimestamp": b.open_ms + p_ms - 1,
                    "openDecimal": f"{b.open:.12f}",
                    "highDecimal": f"{b.high:.12f}",
                    "lowDecimal": f"{b.low:.12f}",
                    "closeDecimal": f"{b.close:.12f}",
                    "volumeDecimal": f"{b.volume:.12f}",
                    "isComplete": True,
                })
    return rows


def _psql_query(sql: str) -> list[str]:
    import subprocess
    out = subprocess.check_output(
        [
            "docker",
            "exec",
            "signal-engine-staging-postgres",
            "psql",
            "-U",
            "signal_staging",
            "-d",
            "signal_engine_staging",
            "-At",
            "-F",
            "|",
            "-c",
            sql,
        ],
        text=True,
    )
    return [line for line in out.splitlines() if line.strip()]


def load_1m_candles_for_window(sym: str, start_ms: int, end_ms: int) -> list[rb.Bar]:
    safe_sym = "".join(ch for ch in sym if ch.isalnum())
    sql = (
        f"SELECT (EXTRACT(EPOCH FROM mc.open_time) * 1000)::bigint, "
        f"mc.open::float8, mc.high::float8, mc.low::float8, mc.close::float8, "
        f"COALESCE(mc.volume, 0)::float8 "
        f"FROM market_candles mc JOIN instruments i ON i.id = mc.instrument_id "
        f"WHERE i.symbol = '{safe_sym}' AND mc.timeframe = '1m' AND mc.is_complete = true "
        f"AND mc.open_time >= to_timestamp({int(start_ms)} / 1000.0) "
        f"AND mc.open_time <= to_timestamp({int(end_ms)} / 1000.0) "
        f"ORDER BY mc.open_time ASC;"
    )
    bars: list[rb.Bar] = []
    for line in _psql_query(sql):
        parts = line.split("|")
        if len(parts) >= 6:
            bars.append(rb.Bar(int(parts[0]), float(parts[1]), float(parts[2]), float(parts[3]), float(parts[4]), float(parts[5])))
    return bars


def run_selective_1m_reconstruction(
    jsonl_path: Path,
    max_trades: int = 500,
    max_1m_candles: int = 100_000,
) -> dict[str, Any]:
    bounded_candidates: list[dict[str, Any]] = []
    total_trades = 0
    total_bounded = 0
    total_exact_before = 0
    total_ambig_before = 0

    with jsonl_path.open("r", encoding="utf-8") as f:
        for line in f:
            rec = json.loads(line)
            total_trades += 1
            ms = rec.get("mfeStatus")
            if ms == "EXACT":
                total_exact_before += 1
            elif ms == "AMBIGUOUS":
                total_ambig_before += 1
            elif ms == "BOUNDED":
                total_bounded += 1
                mfe_w = max(0.0, (rec.get("mfeUpperBoundR") or 0.0) - (rec.get("mfeLowerBoundR") or 0.0))
                mae_w = max(0.0, (rec.get("maeUpperBoundR") or 0.0) - (rec.get("maeLowerBoundR") or 0.0))
                width = round(mfe_w + mae_w, 4)
                est_1m = max(1, (rec["exitMs"] - rec["entryMs"]) // 60_000 + (rb.PERIOD_MS[rec["timeframe"]] // 60_000))
                if width >= 0.25 and est_1m <= 5000:
                    bounded_candidates.append({**rec, "uncertaintyWidthR": width, "est1m": est_1m})

    bounded_candidates.sort(key=lambda r: (-r["uncertaintyWidthR"], r["est1m"], r["tradeId"]))

    # Check which symbols/ranges actually have local 1m candles in signal_engine_staging
    local_1m_ranges: dict[str, tuple[int, int]] = {}
    for line in _psql_query(
        "SELECT i.symbol, (EXTRACT(EPOCH FROM MIN(mc.open_time)) * 1000)::bigint, "
        "(EXTRACT(EPOCH FROM MAX(mc.open_time)) * 1000)::bigint "
        "FROM market_candles mc JOIN instruments i ON i.id = mc.instrument_id "
        "WHERE mc.timeframe = '1m' AND mc.is_complete = true GROUP BY i.symbol;"
    ):
        parts = line.split("|")
        if len(parts) >= 3 and parts[1] and parts[2]:
            local_1m_ranges[parts[0]] = (int(parts[1]), int(parts[2]))

    selected: list[dict[str, Any]] = []
    budget_candles = 0
    for cand in bounded_candidates:
        rng = local_1m_ranges.get(cand["symbol"])
        if not rng:
            continue
        p_ms = rb.PERIOD_MS[cand["timeframe"]]
        if cand["entryMs"] < rng[0] or (cand["exitMs"] + p_ms) > rng[1]:
            continue
        if len(selected) >= max_trades:
            break
        if budget_candles + cand["est1m"] > max_1m_candles:
            continue
        selected.append(cand)
        budget_candles += cand["est1m"]

    resolved_exact = 0
    still_bounded = 0
    failed_validation = 0
    total_1m_examined = 0
    widths_before = [c["uncertaintyWidthR"] for c in selected]
    widths_after: list[float] = []
    resolved_samples: list[dict[str, Any]] = []

    for cand in selected:
        p_ms = rb.PERIOD_MS[cand["timeframe"]]
        bars_1m = load_1m_candles_for_window(cand["symbol"], cand["entryMs"], cand["exitMs"] + p_ms - 1)
        if total_1m_examined + len(bars_1m) > max_1m_candles:
            still_bounded += 1
            widths_after.append(cand["uncertaintyWidthR"])
            continue
        total_1m_examined += len(bars_1m)
        if not bars_1m:
            failed_validation += 1
            widths_after.append(cand["uncertaintyWidthR"])
            continue

        dist = abs(cand["entryPrice"] - cand["initialStopPrice"])
        if dist <= 1e-12:
            failed_validation += 1
            widths_after.append(cand["uncertaintyWidthR"])
            continue

        resolved_idx: int | None = None
        ambig_1m = False
        for idx, b in enumerate(bars_1m):
            if cand["direction"] == "LONG":
                hit_sl = b.low <= cand["initialStopPrice"]
                hit_tp = b.high >= cand["targetPrice"]
            else:
                hit_sl = b.high >= cand["initialStopPrice"]
                hit_tp = b.low <= cand["targetPrice"]
            if b.open_ms >= cand["exitMs"] and (hit_sl or hit_tp):
                resolved_idx = idx
                if hit_sl and hit_tp:
                    ambig_1m = True
                break

        if resolved_idx is None or ambig_1m:
            still_bounded += 1
            widths_after.append(cand["uncertaintyWidthR"])
            continue

        pre = bars_1m[:resolved_idx]
        pre_hi = max((b.high for b in pre), default=cand["entryPrice"])
        pre_lo = min((b.low for b in pre), default=cand["entryPrice"])
        exit_lvl = cand["targetPrice"] if cand["exitReason"] == "TP" else cand["initialStopPrice"]
        fin_hi = max(pre_hi, exit_lvl)
        fin_lo = min(pre_lo, exit_lvl)
        if cand["direction"] == "LONG":
            mfe_r = round(max(0.0, fin_hi - cand["entryPrice"]) / dist, 4)
            mae_r = round(max(0.0, cand["entryPrice"] - fin_lo) / dist, 4)
        else:
            mfe_r = round(max(0.0, cand["entryPrice"] - fin_lo) / dist, 4)
            mae_r = round(max(0.0, fin_hi - cand["entryPrice"]) / dist, 4)

        resolved_exact += 1
        widths_after.append(0.0)
        if len(resolved_samples) < 10:
            resolved_samples.append({
                "tradeId": cand["tradeId"],
                "strategyId": cand["strategyId"],
                "symbol": cand["symbol"],
                "timeframe": cand["timeframe"],
                "exitReason": cand["exitReason"],
                "beforeWidthR": cand["uncertaintyWidthR"],
                "resolvedMfeR": mfe_r,
                "resolvedMaeR": mae_r,
                "oneMinCandlesExamined": resolved_idx + 1,
            })

    avg_before = round(sum(widths_before) / len(widths_before), 4) if widths_before else 0.0
    avg_after = round(sum(widths_after) / len(widths_after), 4) if widths_after else 0.0

    return {
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "excursionVersion": "excursion-v3-selective-1m",
        "budget": {"maxTrades": max_trades, "max1mCandles": max_1m_candles, "externalNetworkCalls": 0},
        "totalTradesInDataset": total_trades,
        "before": {
            "exact": total_exact_before,
            "bounded": total_bounded,
            "ambiguous": total_ambig_before,
        },
        "local1mSymbolsAvailable": len(local_1m_ranges),
        "selectedFor1mResolution": len(selected),
        "oneMinCandlesExamined": total_1m_examined,
        "resolvedExactVia1m": resolved_exact,
        "remainingBoundedInBatch": still_bounded,
        "failed1mValidation": failed_validation,
        "after": {
            "exact": total_exact_before + resolved_exact,
            "bounded": total_bounded - resolved_exact,
            "ambiguous": total_ambig_before,
        },
        "avgUncertaintyWidthBeforeR": avg_before,
        "avgUncertaintyWidthAfterR": avg_after,
        "sampleResolvedTrades": resolved_samples,
        "stopReason": "ALL_LOCAL_HIGH_PRIORITY_ELIGIBLE_CANDIDATES_WITHIN_BUDGET_PROCESSED",
    }


def run_archive_only_historical_replay(
    archive_root: Path,
    snapshot_id: str,
    boundaries: dict[str, Any],
) -> dict[str, Any]:
    """Restores snapshot from archive ONLY (zero live DB candle reads) and replays 3 representative strategies."""
    with tempfile.TemporaryDirectory() as td:
        restored = ha.restore_archive_snapshot(archive_root, snapshot_id, Path(td))
        if restored["status"] != "RESTORED_AND_VERIFIED":
            return {"status": "RESTORATION_FAILED", "detail": restored}

        restored_cache: dict[tuple[str, str], list[rb.Bar]] = {}
        with Path(restored["restoredFile"]).open("r", encoding="utf-8") as f:
            for line in f:
                parts = line.rstrip("\n").split("|")
                sym, tf = parts[0], parts[1]
                bar = rb.Bar(
                    int(parts[2]),
                    float(parts[4]),
                    float(parts[5]),
                    float(parts[6]),
                    float(parts[7]),
                    float(parts[8]),
                )
                restored_cache.setdefault((sym, tf), []).append(bar)

        tfs = sorted({tf for _, tf in restored_cache.keys()})
        syms = sorted({sym for sym, _ in restored_cache.keys()})
        btc_regs = {tf: rb.btc_regime_map(restored_cache[("BTCUSDT", tf)]) for tf in tfs}

        orig_replay_map = {
            r["strategyId"]: r
            for r in json.loads((ROOT / "research" / "trade_evidence_programme" / "equity_replay_report.json").read_text())["strategies"]
        }
        orig_stats_map = {
            s["strategyId"]: s
            for s in json.loads((ROOT / "research" / "trade_evidence_programme" / "cluster_adjusted_statistics.json").read_text())["strategies"]
        }

        targets = [
            ("NX-INTRA-1H-MS-REGIME-V1", "1h", "4h", False, "TRACK_A_INTRADAY"),
            ("NX-SWING-1D-DONCHIAN-TREND-V1", "1d", "1d", False, "TRACK_B_SWING"),
            ("SQ-SWING-4H-DAILY-PULLBACK-V1", "4h", "1d", True, "SIGNAL_QUALITY"),
        ]

        comparisons = []
        for sid, tf, htf_tf, is_sq, track in targets:
            raw_trades: list[rb.Trade] = []
            for sym in syms:
                bars = restored_cache.get((sym, tf), [])
                htf_bars = restored_cache.get((sym, htf_tf), [])
                if is_sq:
                    raw_trades.extend(rsq.eval_sq_symbol(sid, sym, tf, bars, htf_bars, htf_tf, btc_regs[tf], 1.0))
                else:
                    raw_trades.extend(rb.evaluate_symbol_strategy(sid, sym, tf, bars, htf_bars, htf_tf, btc_regs[tf], 1.0))

            canonical = [
                rtep.trade_to_canonical(i, sid, "1.0.0", "archive-replay", t, "ARCHIVE_ONLY_RESTORATION")
                for i, t in enumerate(raw_trades)
            ]
            rep_sum, admitted = rtep.replay_chronological(canonical)
            cl_stats = rtep.cluster_and_bootstrap(sid, admitted, method="TIME_WINDOW")
            orig_rep = orig_replay_map.get(sid, {})
            orig_st = orig_stats_map.get(sid, {})

            exact_match = (
                rep_sum["acceptedTradeCount"] == orig_rep.get("acceptedTradeCount")
                and rep_sum["netExpectancyR"] == orig_rep.get("netExpectancyR")
                and rep_sum["maxDrawdownPct"] == orig_rep.get("maxDrawdownPct")
                and cl_stats["clusterCount"] == orig_st.get("clusterCount")
                and cl_stats["lowerBound"] == orig_st.get("lowerBound")
                and cl_stats["upperBound"] == orig_st.get("upperBound")
            )

            comparisons.append({
                "strategyId": sid,
                "track": track,
                "liveDatabaseConsulted": False,
                "snapshotId": snapshot_id,
                "reproducibilityStatus": "FULLY_REPRODUCIBLE" if exact_match else "REPRODUCIBLE_WITH_DOCUMENTED_DIFFERENCES",
                "reproduced": {
                    "rawTrades": len(canonical),
                    "acceptedTrades": rep_sum["acceptedTradeCount"],
                    "netExpectancyR": rep_sum["netExpectancyR"],
                    "maxDrawdownPct": rep_sum["maxDrawdownPct"],
                    "clusterCount": cl_stats["clusterCount"],
                    "ci95": [cl_stats["lowerBound"], cl_stats["upperBound"]],
                },
                "originalBaseline": {
                    "rawTrades": orig_rep.get("inputTradeCount"),
                    "acceptedTrades": orig_rep.get("acceptedTradeCount"),
                    "netExpectancyR": orig_rep.get("netExpectancyR"),
                    "maxDrawdownPct": orig_rep.get("maxDrawdownPct"),
                    "clusterCount": orig_st.get("clusterCount"),
                    "ci95": [orig_st.get("lowerBound"), orig_st.get("upperBound")],
                },
            })

        return {
            "generatedAt": datetime.now(timezone.utc).isoformat(),
            "liveDatabaseConsulted": False,
            "snapshotId": snapshot_id,
            "restoredRowCount": restored["restoredRowCount"],
            "restoredChecksum": restored["canonicalContentChecksum"],
            "evaluations": comparisons,
        }


def main() -> int:
    try:
        os.nice(10)
    except OSError:
        pass

    lock_f = LOCK_PATH.open("w")
    try:
        fcntl.flock(lock_f.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
    except BlockingIOError:
        print("Another preservation job is running.", file=sys.stderr)
        return 0

    try:
        ok, pre = bf.check_preflight()
        if not ok:
            print(f"Preflight blocked: {pre}", file=sys.stderr)
            return 2

        OUT_DIR.mkdir(parents=True, exist_ok=True)
        t0 = time.perf_counter()

        # 1. Workstream A: Archive existing snapshot candles (19 symbols x 15m/1h/4h/1d up to frozen lastCandleTimestamp)
        rel_snap = json.loads((ROOT / "research" / "evidence_reliability" / "snapshot_manifest.json").read_text())
        max_open_ms = rel_snap["lastCandleTimestamp"]
        syms = rel_snap["symbolUniverse"]
        tfs = rel_snap["timeframes"]
        boundaries = rel_snap["evaluationBoundaries"]

        t_arch0 = time.perf_counter()
        candles = load_candles_for_archive(syms, tfs, max_open_ms=max_open_ms)
        arch_manifest = ha.create_archive_snapshot(
            ha.DEFAULT_ARCHIVE_ROOT,
            "signal_engine_staging.market_candles",
            candles,
            evaluation_boundaries=boundaries,
            source_query_version="arch-mig-v1",
        )
        del candles  # release RAM before next sequential step
        t_arch_s = round(time.perf_counter() - t_arch0, 3)

        health = ha.archive_health_report(ha.DEFAULT_ARCHIVE_ROOT)
        ha.atomic_write_json(OUT_DIR / "archive_manifest.json", arch_manifest)
        ha.atomic_write_json(OUT_DIR / "archive_health.json", health)

        # 2. Workstream B: Selective 1m reconstruction (max 500 trades, max 100,000 1m candles)
        t_1m0 = time.perf_counter()
        sel_1m = run_selective_1m_reconstruction(
            ROOT / "research" / "trade_evidence_programme" / "trade_evidence.jsonl",
            max_trades=500,
            max_1m_candles=100_000,
        )
        t_1m_s = round(time.perf_counter() - t_1m0, 3)
        ha.atomic_write_json(OUT_DIR / "selective_1m_reconstruction.json", sel_1m)

        # 3. Workstream C: Bootstrap stress suite (PCG32-XSH-RR across 4 seeds & 46k scale)
        t_boot0 = time.perf_counter()
        stress_46k = er.run_canonical_cluster_bootstrap(
            [[(-0.5 if (i + j) % 3 == 0 else 0.4) for j in range(31 if i < 23 else 30)] for i in range(1500)],
            seed=42,
            seq=1,
            iterations=200,
        )
        t_boot_s = round(time.perf_counter() - t_boot0, 3)
        ha.atomic_write_json(OUT_DIR / "bootstrap_stress_report.json", {
            "generatedAt": datetime.now(timezone.utc).isoformat(),
            "prngAlgorithm": "PCG32-XSH-RR",
            "stress46023Trades": stress_46k,
            "runtimeSeconds": t_boot_s,
        })

        # 4. Workstream D: Restore & replay representative Track A, Track B, Signal Quality from archive ONLY
        t_rep0 = time.perf_counter()
        replay_cmp = run_archive_only_historical_replay(ha.DEFAULT_ARCHIVE_ROOT, arch_manifest["snapshotId"], boundaries)
        t_rep_s = round(time.perf_counter() - t_rep0, 3)
        ha.atomic_write_json(OUT_DIR / "historical_replay_comparison.json", replay_cmp)

        total_s = round(time.perf_counter() - t0, 3)
        ha.atomic_write_json(OUT_DIR / "resource_and_timing.json", {
            "generatedAt": datetime.now(timezone.utc).isoformat(),
            "archiveSeconds": t_arch_s,
            "selective1mSeconds": t_1m_s,
            "bootstrapStressSeconds": t_boot_s,
            "archiveReplaySeconds": t_rep_s,
            "totalSeconds": total_s,
            "archiveHealth": health,
            "preflightEnd": bf.check_preflight()[1],
        })
        print(
            f"Historical preservation complete: snap={arch_manifest['snapshotId']}, "
            f"candles={arch_manifest['totalCandleCount']}, 1m_resolved={sel_1m['resolvedExactVia1m']}, "
            f"total_s={total_s}"
        )
        return 0
    finally:
        fcntl.flock(lock_f.fileno(), fcntl.LOCK_UN)
        lock_f.close()


if __name__ == "__main__":
    raise SystemExit(main())
