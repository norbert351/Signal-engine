#!/usr/bin/env python3
"""
Audit B Sign-Off: Completely Standalone 135-Trade 1m Excursion Verifier.
- Does NOT import audit_excursion_1m.py or run_historical_preservation_programme.py.
- Loads immutable trade_evidence.jsonl records directly.
- Queries 1m + parent exit candles directly and independently computes MFE/MAE,
  resolving-bar opposite-wick causality, and parent OHLC consistency.
"""

from __future__ import annotations

import json
import subprocess
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
OUT_PATH = ROOT / "research" / "historical_evidence_independent_audit" / "signoff_excursion_135_verification.json"
TRADE_EVIDENCE = ROOT / "research" / "trade_evidence_programme" / "trade_evidence.jsonl"
ALL_135_REF = ROOT / "research" / "historical_evidence_independent_audit" / "independent_excursion_all_135.json"

TF_MS = {"15m": 900_000, "1h": 3_600_000, "4h": 14_400_000, "1d": 86_400_000}


def _pg(sql: str) -> list[str]:
    out = subprocess.check_output(
        ["docker", "exec", "signal-engine-staging-postgres", "psql", "-U", "signal_staging", "-d", "signal_engine_staging", "-At", "-F", "|", "-c", sql],
        text=True,
    )
    return [line for line in out.splitlines() if line.strip()]


def verify_single_trade(tr: dict[str, Any]) -> dict[str, Any]:
    sym = "".join(c for c in tr["symbol"] if c.isalnum())
    tf = "".join(c for c in tr["timeframe"] if c.isalnum())
    p_ms = TF_MS[tf]
    end_ms = tr["exitMs"] + p_ms - 1

    # Load 1m candles in [entryMs, exitMs + p_ms - 1]
    sql_1m = (
        f"SELECT (EXTRACT(EPOCH FROM mc.open_time) * 1000)::bigint, mc.high::float8, mc.low::float8, mc.is_complete "
        f"FROM market_candles mc JOIN instruments i ON i.id = mc.instrument_id "
        f"WHERE i.symbol = '{sym}' AND mc.timeframe = '1m' "
        f"AND mc.open_time >= to_timestamp({int(tr['entryMs'])} / 1000.0) "
        f"AND mc.open_time <= to_timestamp({int(end_ms)} / 1000.0) "
        f"ORDER BY mc.open_time ASC;"
    )
    bars_1m: list[tuple[int, float, float]] = []
    seen_ts: set[int] = set()
    for line in _pg(sql_1m):
        ts_s, hi_s, lo_s, comp_s = line.split("|")
        ts = int(ts_s)
        hi, lo = float(hi_s), float(lo_s)
        if comp_s != "t" or hi < lo or lo <= 0 or ts in seen_ts:
            continue
        seen_ts.add(ts)
        bars_1m.append((ts, hi, lo))

    # Load parent exit candle
    sql_par = (
        f"SELECT mc.high::float8, mc.low::float8 FROM market_candles mc JOIN instruments i ON i.id = mc.instrument_id "
        f"WHERE i.symbol = '{sym}' AND mc.timeframe = '{tf}' AND mc.is_complete = true "
        f"AND mc.open_time = to_timestamp({int(tr['exitMs'])} / 1000.0) LIMIT 1;"
    )
    par_rows = _pg(sql_par)
    par_hi, par_lo = (float(par_rows[0].split("|")[0]), float(par_rows[0].split("|")[1])) if par_rows else (None, None)

    exit_1m = [b for b in bars_1m if b[0] >= tr["exitMs"]]
    parent_ok = (
        par_hi is not None
        and par_lo is not None
        and len(exit_1m) > 0
        and max(b[1] for b in exit_1m) <= par_hi * (1 + 1e-6)
        and min(b[2] for b in exit_1m) >= par_lo - par_hi * 1e-6
    )

    risk = abs(tr["entryPrice"] - tr["initialStopPrice"])
    res_idx = None
    ambig = False
    for idx, (ts, hi, lo) in enumerate(bars_1m):
        hit_sl = (lo <= tr["initialStopPrice"]) if tr["direction"] == "LONG" else (hi >= tr["initialStopPrice"])
        hit_tp = (hi >= tr["targetPrice"]) if tr["direction"] == "LONG" else (lo <= tr["targetPrice"])
        if ts >= tr["exitMs"] and (hit_sl or hit_tp):
            res_idx = idx
            ambig = hit_sl and hit_tp
            break

    if res_idx is None or ambig or not parent_ok:
        return {"tradeId": tr["tradeId"], "status": "FAIL_OR_NON_EXACT", "parentOk": parent_ok, "resIdx": res_idx, "ambig": ambig}

    pre = bars_1m[:res_idx]
    _, res_hi, res_lo = bars_1m[res_idx]
    pre_hi = max((b[1] for b in pre), default=tr["entryPrice"])
    pre_lo = min((b[2] for b in pre), default=tr["entryPrice"])
    exit_lvl = tr["targetPrice"] if tr["exitReason"] == "TP" else tr["initialStopPrice"]

    if tr["direction"] == "LONG":
        if tr["exitReason"] == "TP":
            mfe_r = round(max(0.0, exit_lvl - tr["entryPrice"]) / risk, 4)
            mae_lo_r = round(max(0.0, tr["entryPrice"] - pre_lo) / risk, 4)
            mae_hi_r = round(max(0.0, tr["entryPrice"] - min(pre_lo, res_lo)) / risk, 4)
            exact = mae_lo_r == mae_hi_r
            mae_r = mae_lo_r
        else:
            mae_r = round(max(0.0, tr["entryPrice"] - exit_lvl) / risk, 4)
            mfe_lo_r = round(max(0.0, pre_hi - tr["entryPrice"]) / risk, 4)
            mfe_hi_r = round(max(0.0, max(pre_hi, res_hi) - tr["entryPrice"]) / risk, 4)
            exact = mfe_lo_r == mfe_hi_r
            mfe_r = mfe_lo_r
    else:
        if tr["exitReason"] == "TP":
            mfe_r = round(max(0.0, tr["entryPrice"] - exit_lvl) / risk, 4)
            mae_lo_r = round(max(0.0, pre_hi - tr["entryPrice"]) / risk, 4)
            mae_hi_r = round(max(0.0, max(pre_hi, res_hi) - tr["entryPrice"]) / risk, 4)
            exact = mae_lo_r == mae_hi_r
            mae_r = mae_lo_r
        else:
            mae_r = round(max(0.0, exit_lvl - tr["entryPrice"]) / risk, 4)
            mfe_lo_r = round(max(0.0, tr["entryPrice"] - pre_lo) / risk, 4)
            mfe_hi_r = round(max(0.0, tr["entryPrice"] - min(pre_lo, res_lo)) / risk, 4)
            exact = mfe_lo_r == mfe_hi_r
            mfe_r = mfe_lo_r

    return {
        "tradeId": tr["tradeId"],
        "strategyId": tr["strategyId"],
        "symbol": tr["symbol"],
        "timeframe": tr["timeframe"],
        "status": "EXACT" if exact else "BOUNDED",
        "parentOk": parent_ok,
        "mfeR": mfe_r,
        "maeR": mae_r,
        "candlesExamined": len(bars_1m),
        "candlesUsed": res_idx + 1,
    }


def main() -> int:
    ref_all = json.loads(ALL_135_REF.read_text(encoding="utf-8"))
    ref_by_id = {t["tradeId"]: t for t in ref_all["trades"]}

    orig_by_id: dict[str, dict[str, Any]] = {}
    with TRADE_EVIDENCE.open("r", encoding="utf-8") as f:
        for line in f:
            rec = json.loads(line)
            if rec["tradeId"] in ref_by_id:
                orig_by_id[rec["tradeId"]] = rec

    results = []
    mismatches = 0
    for tid, ref_rec in ref_by_id.items():
        v = verify_single_trade(orig_by_id[tid])
        ref_res = ref_rec["independentResult"]
        if (
            v["status"] != ref_rec["independentStatus"]
            or v["mfeR"] != ref_res["mfeBoundsR"][0]
            or v["maeR"] != ref_res["maeBoundsR"][0]
        ):
            mismatches += 1
        results.append(v)

    payload = {
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "totalVerified": len(results),
        "exactCount": sum(1 for r in results if r["status"] == "EXACT"),
        "mismatchesVsAudit2": mismatches,
        "trades": results,
    }
    OUT_PATH.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"totalVerified": len(results), "exactCount": payload["exactCount"], "mismatches": mismatches}))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
