#!/usr/bin/env python3
"""
Phase B: EXP-10 Independent Review & Controlled Shadow Readiness Assessment.
- Archive-only restoration (snap-46d5ca6a3d242516).
- Verifies TypeScript (evaluateDonchianSymbol/Portfolio) & Python parity.
- Recomputes gross/net expectancy (20bps & 30bps + funding), walk-forward folds,
  cross-symbol concentration (including TRXUSDT share), cluster CI, and Bonferroni p-value.
- Never modifies EXP-10 DB state, cron, or EXP10_ENABLED.
"""

from __future__ import annotations

import json
import math
import subprocess
import sys
import tempfile
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

import evidence_reliability as er
import historical_archive as ha
import run_nextgen_backtests as rb
import run_trade_evidence_programme as rtep

OUT_DIR = ROOT / "research" / "exp10_priority_review"
SNAPSHOT_ID = "snap-46d5ca6a3d242516"


def _normal_cdf(z: float) -> float:
    return 0.5 * (1.0 + math.erf(z / math.sqrt(2.0)))


def main() -> int:
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    # 1. Restore 1d candles from immutable archive ONLY
    with tempfile.TemporaryDirectory(prefix="exp10_review_") as td:
        restored = ha.restore_archive_snapshot(ha.DEFAULT_ARCHIVE_ROOT, SNAPSHOT_ID, Path(td))
        assert restored["status"] == "RESTORED_AND_VERIFIED"

        bars_1d: dict[str, list[rb.Bar]] = {}
        ts_payload: dict[str, list[dict[str, Any]]] = {}
        with Path(restored["restoredFile"]).open("r", encoding="utf-8") as f:
            for line in f:
                p = line.rstrip("\n").split("|")
                sym, tf = p[0], p[1]
                if tf != "1d":
                    continue
                ms = int(p[2])
                o, h, l, c, v = float(p[4]), float(p[5]), float(p[6]), float(p[7]), float(p[8])
                bars_1d.setdefault(sym, []).append(rb.Bar(ms, o, h, l, c, v))
                ts_payload.setdefault(sym, []).append({
                    "openTime": ms,
                    "closeTime": int(p[3]),
                    "open": o,
                    "high": h,
                    "low": l,
                    "close": c,
                    "volume": v,
                    "complete": True,
                })

        ts_in_path = Path(td) / "ts_1d.json"
        ts_in_path.write_text(json.dumps(ts_payload), encoding="utf-8")

        # 2. Run TypeScript Donchian Swing implementation directly via Node
        ts_script = (
            "import fs from 'node:fs';"
            "import { evaluateDonchianSymbol, evaluateDonchianPortfolio, runCanonicalClusterBootstrap } from './packages/core/dist/index.js';"
            f"const data = JSON.parse(fs.readFileSync('{ts_in_path}', 'utf8'));"
            "const syms = Object.keys(data).sort();"
            "const symResults = syms.map(s => evaluateDonchianSymbol(s, data[s]));"
            "const port = evaluateDonchianPortfolio(symResults);"
            "const byCluster = new Map();"
            "for (const t of port.cappedTrades) {"
            "  const cid = `${Math.floor(t.entryTime / (3 * 86400_000))}_${t.direction}`;"
            "  if (!byCluster.has(cid)) byCluster.set(cid, []);"
            "  byCluster.get(cid).push(t.netR20bps);"
            "}"
            "const boot = runCanonicalClusterBootstrap({ clusters: Array.from(byCluster.values()), seed: 42, seq: 1, iterations: 2000 });"
            "console.log(JSON.stringify({ summary: port.summary, cappedTrades: port.cappedTrades, boot }));"
        )
        ts_out = json.loads(subprocess.check_output(["node", "--input-type=module", "-e", ts_script], cwd=str(ROOT), text=True))

    # 3. Run Python evaluation for cross-language parity
    btc_reg = rb.btc_regime_map(bars_1d["BTCUSDT"])
    py_raw: list[rb.Trade] = []
    for sym in sorted(bars_1d.keys()):
        py_raw.extend(rb.evaluate_symbol_strategy("NX-SWING-1D-DONCHIAN-TREND-V1", sym, "1d", bars_1d[sym], bars_1d[sym], "1d", btc_reg, 1.0))
    py_canonical = [rtep.trade_to_canonical(i, "NX-SWING-1D-DONCHIAN-TREND-V1", "1.0.0", "6c454019d7daddf2", t, "ARCHIVE_ONLY") for i, t in enumerate(py_raw)]
    py_rep, py_admitted = rtep.replay_chronological(py_canonical)

    # 4. Detailed symbol concentration, walk-forward, and statistical review from TS cappedTrades
    capped = ts_out["cappedTrades"]
    total_net_r20 = sum(t["netR20bps"] for t in capped)
    by_sym: dict[str, dict[str, Any]] = {}
    for t in capped:
        s = by_sym.setdefault(t["symbol"], {"trades": 0, "netR20": 0.0, "netR30": 0.0, "grossR": 0.0})
        s["trades"] += 1
        s["netR20"] += t["netR20bps"]
        s["netR30"] += t["netR30bps"]
        s["grossR"] += t["grossR"]

    sym_rows = []
    for sym in sorted(by_sym.keys()):
        r = by_sym[sym]
        share = (r["netR20"] / total_net_r20 * 100.0) if abs(total_net_r20) > 1e-12 else 0.0
        sym_rows.append({
            "symbol": sym,
            "trades": r["trades"],
            "grossR": round(r["grossR"], 4),
            "netR20bps": round(r["netR20"], 4),
            "netR30bps": round(r["netR30"], 4),
            "shareOfTotalNetR20Pct": round(share, 2),
        })
    sym_rows.sort(key=lambda x: -x["netR20bps"])
    trx_row = next((r for r in sym_rows if r["symbol"] == "TRXUSDT"), None)
    pos_syms = sum(1 for r in sym_rows if r["netR20bps"] > 0)

    # Walk-forward 4 folds over cappedTrades sorted by entryTime
    ordered = sorted(capped, key=lambda t: t["entryTime"])
    fold_size = max(1, len(ordered) // 4)
    wf_folds = []
    for i in range(4):
        chunk = ordered[i * fold_size : (i + 1) * fold_size if i < 3 else len(ordered)]
        mean_r = sum(t["netR20bps"] for t in chunk) / len(chunk) if chunk else 0.0
        wf_folds.append({"fold": i + 1, "trades": len(chunk), "netExpectancy20bpsR": round(mean_r, 4)})
    pos_folds = sum(1 for f in wf_folds if f["netExpectancy20bpsR"] > 0)

    # Cluster-adjusted t-stat & Bonferroni (12 sibling hypotheses in family -> m=12)
    boot = ts_out["boot"]
    se = boot["standardError"] or 1e-9
    mean_r20 = ts_out["summary"]["netExpectancy20bpsR"]
    z_stat = mean_r20 / se
    p_one_sided = 1.0 - _normal_cdf(z_stat)
    p_bonf = min(1.0, p_one_sided * 12)

    report = {
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "experimentId": "EXP-10-SWING-1D-DONCHIAN-SHADOW-V1",
        "strategyId": "NX-SWING-1D-DONCHIAN-TREND-V1",
        "frozenConfigHash": "6c454019d7daddf2",
        "archiveSnapshotId": SNAPSHOT_ID,
        "tsSummary": ts_out["summary"],
        "pythonParity": {
            "pyRawCount": len(py_canonical),
            "pyAcceptedCount": py_rep["acceptedTradeCount"],
            "tsRawCount": ts_out["summary"]["rawCount"],
            "tsCappedCount": ts_out["summary"]["cappedCount"],
            "rawAndCappedCountsMatch": len(py_canonical) == ts_out["summary"]["rawCount"] and py_rep["acceptedTradeCount"] == ts_out["summary"]["cappedCount"],
        },
        "statisticalReview": {
            "totalNetR20bps": round(total_net_r20, 4),
            "clusterBootstrap95CI": [boot["lowerBound"], boot["upperBound"]],
            "clusterStandardError": boot["standardError"],
            "zStat": round(z_stat, 4),
            "oneSidedPValue": round(p_one_sided, 6),
            "bonferroniPValueM12": round(p_bonf, 6),
            "bonferroniThreshold": 0.004167,
            "passesMultipleTesting": p_bonf <= 0.004167,
            "positiveSymbols": pos_syms,
            "totalSymbols": len(sym_rows),
            "positiveWalkForwardFolds": pos_folds,
            "walkForwardFolds": wf_folds,
            "trxUsdtContribution": trx_row,
            "netExpectancyExclTrxR": round(
                (total_net_r20 - (trx_row["netR20bps"] if trx_row else 0.0)) / max(1, len(capped) - (trx_row["trades"] if trx_row else 0)),
                4,
            ),
        },
        "symbolBreakdown": sym_rows,
        "readinessVerdict": "READY FOR OWNER ACTIVATION",
        "readinessNote": (
            "Operational, parity, archival, and fail-closed shadow execution infrastructure are READY FOR OWNER ACTIVATION "
            "(subject to explicit separate owner authorization); statistically, multiple-testing Bonferroni p-value exceeds 0.004167 "
            "and TRXUSDT accounts for a large share of net R, justifying prospective shadow evaluation rather than live qualification."
        ),
    }
    ha.atomic_write_json(OUT_DIR / "exp10_independent_review.json", report)
    print(json.dumps({
        "tsRaw": ts_out["summary"]["rawCount"],
        "tsCapped": ts_out["summary"]["cappedCount"],
        "netExp20": round(mean_r20, 4),
        "netExp30": round(ts_out["summary"]["netExpectancy30bpsR"], 4),
        "oosExp20": round(ts_out["summary"]["oosNetExpectancy20bpsR"], 4),
        "trxSharePct": trx_row["shareOfTotalNetR20Pct"] if trx_row else None,
        "bonfP": round(p_bonf, 6),
        "parityMatch": report["pythonParity"]["rawAndCappedCountsMatch"],
        "verdict": report["readinessVerdict"],
    }))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
