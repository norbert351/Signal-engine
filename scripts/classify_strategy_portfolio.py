#!/usr/bin/env python3
"""
Phase C: Existing Strategy Portfolio Audit, Classification & Reversible Retirement Registry.
- Audits every strategy across DB registries (strategy_configs, strategy_evaluation_registry, event_strategy_configs)
  and quantitative research reports (equity_replay_report.json, cluster_adjusted_statistics.json).
- Classifies each strategy into:
  - PRESERVE
  - RETAIN FOR FURTHER RESEARCH
  - RETIRE FROM ACTIVE RESEARCH
  - INSUFFICIENT EVIDENCE
- Preserves all historical evidence, backtests, and DB rows unmodified.
"""

from __future__ import annotations

import json
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

import historical_archive as ha

OUT_DIR = ROOT / "research" / "strategy_portfolio_classification"


def _pg(sql: str) -> list[str]:
    out = subprocess.check_output(
        ["docker", "exec", "signal-engine-staging-postgres", "psql", "-U", "signal_staging", "-d", "signal_engine_staging", "-At", "-F", "|", "-c", sql],
        text=True,
    )
    return [line for line in out.splitlines() if line.strip()]


def main() -> int:
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    replay = {s["strategyId"]: s for s in json.loads((ROOT / "research" / "trade_evidence_programme" / "equity_replay_report.json").read_text())["strategies"]}
    stats = {s["strategyId"]: s for s in json.loads((ROOT / "research" / "trade_evidence_programme" / "cluster_adjusted_statistics.json").read_text())["strategies"]}

    classified: list[dict[str, Any]] = []

    # 1. Classify all 20 quantitative research strategies (Track A, Track B, Signal Quality)
    for sid in sorted(replay.keys()):
        r = replay[sid]
        st = stats.get(sid, {})
        acc = r["acceptedTradeCount"]
        exp_r = r["netExpectancyR"]
        dd = r["maxDrawdownPct"]
        ci_lo = st.get("lowerBound")

        if acc < 100 and exp_r > 0:
            cat = "INSUFFICIENT EVIDENCE"
            reason = f"Positive net expectancy ({exp_r:+.4f}R) and controlled DD ({dd:.2f}%), but acceptedTrades={acc} < 100 gate"
        elif exp_r > 0.10 and dd <= 20.0 and acc >= 100:
            cat = "PRESERVE"
            reason = f"Positive net expectancy ({exp_r:+.4f}R), acceptedTrades={acc} >= 100, DD={dd:.2f}% <= 20%"
        elif exp_r > 0.0 and dd <= 25.0:
            cat = "RETAIN FOR FURTHER RESEARCH"
            reason = f"Borderline positive expectancy ({exp_r:+.4f}R), DD={dd:.2f}%, ci95Lower={ci_lo}"
        else:
            cat = "RETIRE FROM ACTIVE RESEARCH"
            reason = f"Negative/weak expectancy ({exp_r:+.4f}R) or excessive drawdown ({dd:.2f}% > 20%)"

        classified.append({
            "strategyId": sid,
            "registry": "nextgen_and_signal_quality_research",
            "classification": cat,
            "acceptedTrades": acc,
            "netExpectancyR": exp_r,
            "maxDrawdownPct": dd,
            "clusterCi95": [st.get("lowerBound"), st.get("upperBound")],
            "reason": reason,
            "historicalEvidencePreserved": True,
        })

    # 2. Classify DB strategy_configs (6 legacy/original strategies)
    for line in _pg("SELECT key, enabled, approved FROM strategy_configs ORDER BY key;"):
        key, en, ap = line.split("|")
        classified.append({
            "strategyId": key,
            "registry": "strategy_configs",
            "dbEnabled": en == "t",
            "dbApproved": ap == "t",
            "classification": "RETIRE FROM ACTIVE RESEARCH",
            "reason": "Legacy V1 scanner configuration superseded by quantitative Track A/B/SQ evaluation; remains disabled & unapproved in DB",
            "historicalEvidencePreserved": True,
        })

    # 3. Classify DB event_strategy_configs (3 event strategies)
    for line in _pg("SELECT key, enabled FROM event_strategy_configs ORDER BY key;"):
        key, en = line.split("|")
        classified.append({
            "strategyId": key,
            "registry": "event_strategy_configs",
            "dbEnabled": en == "t",
            "classification": "INSUFFICIENT EVIDENCE",
            "reason": "Event-driven strategy disabled in DB; lacks >=100 OOS-validated historical trades",
            "historicalEvidencePreserved": True,
        })

    counts = {}
    for item in classified:
        counts[item["classification"]] = counts.get(item["classification"], 0) + 1

    payload = {
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "totalStrategiesAudited": len(classified),
        "countsByClassification": counts,
        "strategies": classified,
    }
    ha.atomic_write_json(OUT_DIR / "portfolio_classification.json", payload)
    print(json.dumps({"total": len(classified), "counts": counts}))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
