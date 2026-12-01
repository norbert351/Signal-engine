#!/usr/bin/env python3
"""
Audit 2: Independent Verification of the 135 Selectively Reconstructed Trades.
- Reproduces the 135-trade selection deterministically from trade_evidence.jsonl.
- Deterministically stratifies and samples >= 60 trades (seed=20261201).
- Verifies all 135 trades AND records detailed independent MFE/MAE calculations for the stratified sample.
- Checks parent-candle consistency, resolving-1m-bar causality, and initial risk normalization.
- Never modifies trade_evidence.jsonl or historical trade outcomes.
"""

from __future__ import annotations

import hashlib
import json
import random
import statistics
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

import historical_archive as ha
import run_nextgen_backtests as rb

OUT_DIR = ROOT / "research" / "historical_evidence_independent_audit"
TRADE_EVIDENCE_PATH = ROOT / "research" / "trade_evidence_programme" / "trade_evidence.jsonl"


def _psql_query(sql: str) -> list[str]:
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


def _load_1m_bars(sym: str, start_ms: int, end_ms: int) -> list[dict[str, Any]]:
    safe_sym = "".join(ch for ch in sym if ch.isalnum())
    sql = (
        f"SELECT (EXTRACT(EPOCH FROM mc.open_time) * 1000)::bigint, "
        f"mc.open::float8, mc.high::float8, mc.low::float8, mc.close::float8, "
        f"COALESCE(mc.volume, 0)::float8, mc.is_complete "
        f"FROM market_candles mc JOIN instruments i ON i.id = mc.instrument_id "
        f"WHERE i.symbol = '{safe_sym}' AND mc.timeframe = '1m' "
        f"AND mc.open_time >= to_timestamp({int(start_ms)} / 1000.0) "
        f"AND mc.open_time <= to_timestamp({int(end_ms)} / 1000.0) "
        f"ORDER BY mc.open_time ASC;"
    )
    rows: list[dict[str, Any]] = []
    for line in _psql_query(sql):
        parts = line.split("|")
        if len(parts) >= 7:
            rows.append({
                "openMs": int(parts[0]),
                "open": float(parts[1]),
                "high": float(parts[2]),
                "low": float(parts[3]),
                "close": float(parts[4]),
                "volume": float(parts[5]),
                "complete": parts[6] == "t",
            })
    return rows


def _load_parent_exit_bar(sym: str, tf: str, exit_ms: int) -> dict[str, Any] | None:
    safe_sym = "".join(ch for ch in sym if ch.isalnum())
    safe_tf = "".join(ch for ch in tf if ch.isalnum())
    sql = (
        f"SELECT (EXTRACT(EPOCH FROM mc.open_time) * 1000)::bigint, "
        f"mc.high::float8, mc.low::float8 "
        f"FROM market_candles mc JOIN instruments i ON i.id = mc.instrument_id "
        f"WHERE i.symbol = '{safe_sym}' AND mc.timeframe = '{safe_tf}' AND mc.is_complete = true "
        f"AND mc.open_time = to_timestamp({int(exit_ms)} / 1000.0) LIMIT 1;"
    )
    lines = _psql_query(sql)
    if not lines:
        return None
    parts = lines[0].split("|")
    return {"openMs": int(parts[0]), "high": float(parts[1]), "low": float(parts[2])}


def independent_reconstruct_1m(trade: dict[str, Any], bars_1m: list[dict[str, Any]], parent_exit: dict[str, Any] | None) -> dict[str, Any]:
    """
    Independent causal 1m excursion verifier.
    Distinguishes true EXACT (both MFE & MAE exact) from PARTIAL_EXACT_ONE_SIDED_BOUNDED
    when the resolving 1m bar's opposite wick exceeds prior extremes.
    """
    p_ms = rb.PERIOD_MS[trade["timeframe"]]
    exit_end = trade["exitMs"] + p_ms - 1

    dedup: dict[int, dict[str, Any]] = {}
    dup_1m = 0
    incomplete_1m = 0
    for b in bars_1m:
        if not b.get("complete", True):
            incomplete_1m += 1
            continue
        ts = b["openMs"]
        if ts < trade["entryMs"] or ts > exit_end or b["high"] < b["low"] or b["low"] <= 0:
            continue
        if ts in dedup:
            dup_1m += 1
        dedup[ts] = b

    ordered = [dedup[k] for k in sorted(dedup.keys())]
    if not ordered:
        return {"status": "UNAVAILABLE", "reason": "NO_1M_BARS", "parentConsistent": False}

    exit_1m = [b for b in ordered if trade["exitMs"] <= b["openMs"] <= exit_end]
    parent_consistent = True
    if parent_exit is None or not exit_1m:
        parent_consistent = False
    else:
        max_1m = max(b["high"] for b in exit_1m)
        min_1m = min(b["low"] for b in exit_1m)
        tol = parent_exit["high"] * 1e-6
        if max_1m > parent_exit["high"] + tol or min_1m < parent_exit["low"] - tol:
            parent_consistent = False

    risk = abs(trade["entryPrice"] - trade["initialStopPrice"])
    if risk <= 1e-12:
        return {"status": "INVALID", "reason": "ZERO_RISK", "parentConsistent": parent_consistent}

    resolved_idx: int | None = None
    both_hit = False
    for i, b in enumerate(ordered):
        if trade["direction"] == "LONG":
            hit_sl = b["low"] <= trade["initialStopPrice"]
            hit_tp = b["high"] >= trade["targetPrice"]
        else:
            hit_sl = b["high"] >= trade["initialStopPrice"]
            hit_tp = b["low"] <= trade["targetPrice"]
        if b["openMs"] >= trade["exitMs"] and (hit_sl or hit_tp):
            resolved_idx = i
            if hit_sl and hit_tp:
                both_hit = True
            break

    if resolved_idx is None or both_hit:
        return {
            "status": "AMBIGUOUS" if both_hit else "BOUNDED",
            "reason": "SAME_1M_BAR_SL_AND_TP" if both_hit else "NO_EXIT_TRIGGER_IN_1M",
            "parentConsistent": parent_consistent,
            "candlesUsed": len(ordered),
        }

    pre = ordered[:resolved_idx]
    res_bar = ordered[resolved_idx]
    pre_hi = max((b["high"] for b in pre), default=trade["entryPrice"])
    pre_lo = min((b["low"] for b in pre), default=trade["entryPrice"])

    exit_lvl = trade["targetPrice"] if trade["exitReason"] == "TP" else trade["initialStopPrice"]

    # Check whether the resolving 1m bar's opposite extreme exceeds pre-resolution extremes
    if trade["direction"] == "LONG":
        if trade["exitReason"] == "TP":
            mfe_r = round(max(0.0, exit_lvl - trade["entryPrice"]) / risk, 4)
            mae_lo = round(max(0.0, trade["entryPrice"] - pre_lo) / risk, 4)
            mae_hi = round(max(0.0, trade["entryPrice"] - min(pre_lo, res_bar["low"])) / risk, 4)
            mfe_exact, mae_exact = True, (mae_lo == mae_hi)
            mfe_lo = mfe_hi = mfe_r
        else:
            mae_r = round(max(0.0, trade["entryPrice"] - exit_lvl) / risk, 4)
            mfe_lo = round(max(0.0, pre_hi - trade["entryPrice"]) / risk, 4)
            mfe_hi = round(max(0.0, max(pre_hi, res_bar["high"]) - trade["entryPrice"]) / risk, 4)
            mae_exact, mfe_exact = True, (mfe_lo == mfe_hi)
            mae_lo = mae_hi = mae_r
    else:
        if trade["exitReason"] == "TP":
            mfe_r = round(max(0.0, trade["entryPrice"] - exit_lvl) / risk, 4)
            mae_lo = round(max(0.0, pre_hi - trade["entryPrice"]) / risk, 4)
            mae_hi = round(max(0.0, max(pre_hi, res_bar["high"]) - trade["entryPrice"]) / risk, 4)
            mfe_exact, mae_exact = True, (mae_lo == mae_hi)
            mfe_lo = mfe_hi = mfe_r
        else:
            mae_r = round(max(0.0, exit_lvl - trade["entryPrice"]) / risk, 4)
            mfe_lo = round(max(0.0, trade["entryPrice"] - pre_lo) / risk, 4)
            mfe_hi = round(max(0.0, trade["entryPrice"] - min(pre_lo, res_bar["low"])) / risk, 4)
            mae_exact, mfe_exact = True, (mfe_lo == mfe_hi)
            mae_lo = mae_hi = mae_r

    new_width = round((mfe_hi - mfe_lo) + (mae_hi - mae_lo), 4)
    overall_exact = parent_consistent and mfe_exact and mae_exact
    status = "EXACT" if overall_exact else ("PARENT_MISMATCH" if not parent_consistent else "BOUNDED")

    return {
        "status": status,
        "parentConsistent": parent_consistent,
        "mfeExact": mfe_exact,
        "maeExact": mae_exact,
        "mfeBoundsR": [mfe_lo, mfe_hi],
        "maeBoundsR": [mae_lo, mae_hi],
        "newUncertaintyWidthR": new_width,
        "candlesExamined": len(ordered),
        "candlesUsedToResolution": resolved_idx + 1,
        "sourceChecksum": hashlib.sha256(
            "|".join(f"{b['openMs']}:{b['high']}:{b['low']}" for b in ordered).encode("utf-8")
        ).hexdigest(),
    }


def main() -> int:
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    # 1. Reconstruct exact 135-trade selection from trade_evidence.jsonl
    local_1m_ranges: dict[str, tuple[int, int]] = {}
    for line in _psql_query(
        "SELECT i.symbol, (EXTRACT(EPOCH FROM MIN(mc.open_time)) * 1000)::bigint, "
        "(EXTRACT(EPOCH FROM MAX(mc.open_time)) * 1000)::bigint "
        "FROM market_candles mc JOIN instruments i ON i.id = mc.instrument_id "
        "WHERE mc.timeframe = '1m' AND mc.is_complete = true GROUP BY i.symbol;"
    ):
        p = line.split("|")
        if len(p) >= 3 and p[1] and p[2]:
            local_1m_ranges[p[0]] = (int(p[1]), int(p[2]))

    bounded_candidates: list[dict[str, Any]] = []
    with TRADE_EVIDENCE_PATH.open("r", encoding="utf-8") as f:
        for line in f:
            rec = json.loads(line)
            if rec.get("mfeStatus") == "BOUNDED":
                mfe_w = max(0.0, (rec.get("mfeUpperBoundR") or 0.0) - (rec.get("mfeLowerBoundR") or 0.0))
                mae_w = max(0.0, (rec.get("maeUpperBoundR") or 0.0) - (rec.get("maeLowerBoundR") or 0.0))
                width = round(mfe_w + mae_w, 4)
                est_1m = max(1, (rec["exitMs"] - rec["entryMs"]) // 60_000 + 60)
                if width >= 0.25 and est_1m <= 5000:
                    bounded_candidates.append({**rec, "uncertaintyWidthR": width, "est1m": est_1m})

    bounded_candidates.sort(key=lambda r: (-r["uncertaintyWidthR"], r["est1m"], r["tradeId"]))
    selected_135: list[dict[str, Any]] = []
    budget_used = 0
    for cand in bounded_candidates:
        rng = local_1m_ranges.get(cand["symbol"])
        if not rng:
            continue
        p_ms = rb.PERIOD_MS[cand["timeframe"]]
        if cand["entryMs"] < rng[0] or (cand["exitMs"] + p_ms) > rng[1]:
            continue
        if len(selected_135) >= 500:
            break
        if budget_used + cand["est1m"] > 100_000:
            continue
        selected_135.append(cand)
        budget_used += cand["est1m"]

    # 2. Deterministic stratified sample of 60 trades (seed=20261201)
    rng_py = random.Random(20261201)
    strata: dict[tuple[str, str, str], list[dict[str, Any]]] = {}
    for c in selected_135:
        strata.setdefault((c["timeframe"], c["direction"], c["exitReason"]), []).append(c)
    sample_60: list[dict[str, Any]] = []
    for k in sorted(strata.keys()):
        grp = strata[k]
        take = max(1, round(60 * len(grp) / len(selected_135)))
        chosen = rng_py.sample(grp, min(take, len(grp)))
        sample_60.extend(chosen)
    seen_ids = {t["tradeId"] for t in sample_60}
    remaining = [t for t in selected_135 if t["tradeId"] not in seen_ids]
    if len(sample_60) < 60:
        sample_60.extend(rng_py.sample(remaining, min(60 - len(sample_60), len(remaining))))
    elif len(sample_60) > 60:
        sample_60 = sample_60[:60]

    sample_ids = {t["tradeId"] for t in sample_60}

    # 3. Independently verify ALL 135 trades (and record full provenance for the 60-trade sample)
    verified_all: list[dict[str, Any]] = []
    sample_details: list[dict[str, Any]] = []
    counts_by_status = {"EXACT": 0, "BOUNDED": 0, "AMBIGUOUS": 0, "PARENT_MISMATCH": 0, "UNAVAILABLE": 0, "INVALID": 0}
    parent_mismatch_count = 0
    one_sided_bounded_count = 0
    orig_widths = []
    new_widths = []

    for c in selected_135:
        p_ms = rb.PERIOD_MS[c["timeframe"]]
        bars_1m = _load_1m_bars(c["symbol"], c["entryMs"], c["exitMs"] + p_ms - 1)
        p_exit = _load_parent_exit_bar(c["symbol"], c["timeframe"], c["exitMs"])
        indep = independent_reconstruct_1m(c, bars_1m, p_exit)
        st = indep["status"]
        counts_by_status[st] = counts_by_status.get(st, 0) + 1
        if not indep.get("parentConsistent", True):
            parent_mismatch_count += 1
        if st == "BOUNDED" and (indep.get("mfeExact") or indep.get("maeExact")):
            one_sided_bounded_count += 1
        orig_widths.append(c["uncertaintyWidthR"])
        new_widths.append(indep.get("newUncertaintyWidthR", c["uncertaintyWidthR"]))

        entry_rec = {
            "tradeId": c["tradeId"],
            "strategyId": c["strategyId"],
            "strategyVersion": c["strategyVersion"],
            "configHash": c["configHash"],
            "symbol": c["symbol"],
            "timeframe": c["timeframe"],
            "direction": c["direction"],
            "entryTimestamp": c["entryTimestamp"],
            "exitTimestamp": c["exitTimestamp"],
            "entryPrice": c["entryPrice"],
            "initialStopPrice": c["initialStopPrice"],
            "targetPrice": c["targetPrice"],
            "exitPrice": c["exitPrice"],
            "exitReason": c["exitReason"],
            "originalWidthR": c["uncertaintyWidthR"],
            "previousReportedStatus": "EXACT",
            "independentStatus": st,
            "independentResult": indep,
        }
        verified_all.append(entry_rec)
        if c["tradeId"] in sample_ids:
            sample_details.append(entry_rec)

    reductions = [round(o - n, 4) for o, n in zip(orig_widths, new_widths)]
    summary = {
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "selectionSeed": 20261201,
        "totalSelected": len(selected_135),
        "stratifiedSampleSize": len(sample_details),
        "sampledTradeIds": [s["tradeId"] for s in sample_details],
        "independentClassificationCounts": counts_by_status,
        "parentConsistentFailures": parent_mismatch_count,
        "oneSidedResolvingBarBoundedCount": one_sided_bounded_count,
        "verificationDisagreementsVsPrevious135": len(selected_135) - counts_by_status["EXACT"],
        "meanOrigWidthR": round(statistics.mean(orig_widths), 4),
        "meanNewWidthR": round(statistics.mean(new_widths), 4),
        "meanUncertaintyReductionR": round(statistics.mean(reductions), 4),
        "medianUncertaintyReductionR": round(statistics.median(reductions), 4),
        "sampleDetails": sample_details,
    }
    ha.atomic_write_json(OUT_DIR / "independent_excursion_sample_60.json", summary)
    ha.atomic_write_json(OUT_DIR / "independent_excursion_all_135.json", {
        "generatedAt": summary["generatedAt"],
        "counts": counts_by_status,
        "trades": verified_all,
    })
    print(json.dumps({
        "totalSelected": len(selected_135),
        "sampleSize": len(sample_details),
        "counts": counts_by_status,
        "parentMismatch": parent_mismatch_count,
        "oneSidedBounded": one_sided_bounded_count,
        "meanOrigWidthR": summary["meanOrigWidthR"],
        "meanNewWidthR": summary["meanNewWidthR"],
    }))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
