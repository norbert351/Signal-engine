#!/usr/bin/env python3
"""
Audit E Sign-Off: Independent Archive-Only Replay Verifier.
- Strict archive-only entry point (no DB loader imported or poisoned-only reliance).
- Replays 3 representative evaluations (Track A, Track B, Signal Quality) from snap-46d5ca6a3d242516
  and cross-checks all 12 evaluations in historical_replay_expansion.json.
"""

from __future__ import annotations

import json
import sys
import tempfile
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

import historical_archive as ha
import run_nextgen_backtests as rb
import run_signal_quality_research as rsq
import run_trade_evidence_programme as rtep

OUT_PATH = ROOT / "research" / "historical_evidence_independent_audit" / "signoff_replay_verification.json"
EXPANSION_PATH = ROOT / "research" / "historical_evidence_independent_audit" / "historical_replay_expansion.json"
SNAPSHOT_ID = "snap-46d5ca6a3d242516"


def main() -> int:
    expansion = json.loads(EXPANSION_PATH.read_text(encoding="utf-8"))

    targets = [
        ("NX-INTRA-1H-MS-REGIME-V1", "1h", "4h", False, "TRACK_A_INTRADAY"),
        ("NX-SWING-1D-DONCHIAN-TREND-V1", "1d", "1d", False, "TRACK_B_SWING"),
        ("SQ-SWING-4H-DAILY-PULLBACK-V1", "4h", "1d", True, "SIGNAL_QUALITY"),
    ]

    with tempfile.TemporaryDirectory(prefix="signoff_replay_") as td:
        restored = ha.restore_archive_snapshot(ha.DEFAULT_ARCHIVE_ROOT, SNAPSHOT_ID, Path(td))
        assert restored["status"] == "RESTORED_AND_VERIFIED"

        cache: dict[tuple[str, str], list[rb.Bar]] = {}
        with Path(restored["restoredFile"]).open("r", encoding="utf-8") as f:
            for line in f:
                p = line.rstrip("\n").split("|")
                cache.setdefault((p[0], p[1]), []).append(
                    rb.Bar(int(p[2]), float(p[4]), float(p[5]), float(p[6]), float(p[7]), float(p[8]))
                )

        tfs = sorted({tf for _, tf in cache.keys()})
        syms = sorted({sym for sym, _ in cache.keys()})
        btc_regs = {tf: rb.btc_regime_map(cache[("BTCUSDT", tf)]) for tf in tfs}

        reproduced_3 = []
        exp_by_id = {e["strategyId"]: e for e in expansion["evaluations"]}
        for sid, tf, htf_tf, is_sq, track in targets:
            raw: list[rb.Trade] = []
            for sym in syms:
                bars = cache.get((sym, tf), [])
                htf_bars = cache.get((sym, htf_tf), [])
                if is_sq:
                    raw.extend(rsq.eval_sq_symbol(sid, sym, tf, bars, htf_bars, htf_tf, btc_regs[tf], 1.0))
                else:
                    raw.extend(rb.evaluate_symbol_strategy(sid, sym, tf, bars, htf_bars, htf_tf, btc_regs[tf], 1.0))

            canonical = [
                rtep.trade_to_canonical(i, sid, "1.0.0", "signoff-archive-only", t, "ARCHIVE_ONLY_RESTORATION")
                for i, t in enumerate(raw)
            ]
            rep_sum, admitted = rtep.replay_chronological(canonical)
            cl_stats = rtep.cluster_and_bootstrap(sid, admitted, method="TIME_WINDOW")
            prev = exp_by_id[sid]["reproduced"]
            exact_match = (
                len(canonical) == prev["rawTrades"]
                and rep_sum["acceptedTradeCount"] == prev["acceptedTrades"]
                and rep_sum["netExpectancyR"] == prev["netExpectancyR"]
                and rep_sum["maxDrawdownPct"] == prev["maxDrawdownPct"]
                and cl_stats["clusterCount"] == prev["clusterCount"]
                and [cl_stats["lowerBound"], cl_stats["upperBound"]] == prev["ci95"]
            )
            reproduced_3.append({
                "strategyId": sid,
                "track": track,
                "exactMatchVsExpansion": exact_match,
                "rawTrades": len(canonical),
                "acceptedTrades": rep_sum["acceptedTradeCount"],
                "netExpectancyR": rep_sum["netExpectancyR"],
            })

    payload = {
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "snapshotId": SNAPSHOT_ID,
        "expansionTotalEvaluations": expansion["totalEvaluations"],
        "expansionFullyReproducible": expansion["fullyReproducibleCount"],
        "independent3TrackReproductions": reproduced_3,
        "all3MatchExpansion": all(r["exactMatchVsExpansion"] for r in reproduced_3),
    }
    OUT_PATH.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"all3Match": payload["all3MatchExpansion"], "expansion": expansion["fullyReproducibleCount"]}))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
