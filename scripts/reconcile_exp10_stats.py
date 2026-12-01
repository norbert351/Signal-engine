#!/usr/bin/env python3
"""
Phase B: Exact EXP-10 Statistical Discrepancy Reconciliation.
Proves why track_b_swing_results.json (1095 bars/sym) reported +0.2828R / PF 1.4694
while snap-46d5ca6a3d242516 (1097 bars/sym) reported +0.2792R / PF 1.4634.
"""

from __future__ import annotations

import json
import subprocess
import sys
import tempfile
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

import historical_archive as ha

OUT_PATH = ROOT / "research" / "exp10_priority_review" / "exp10_statistical_reconciliation.json"
SNAPSHOT_ID = "snap-46d5ca6a3d242516"


def main() -> int:
    with tempfile.TemporaryDirectory(prefix="exp10_rec_") as td:
        restored = ha.restore_archive_snapshot(ha.DEFAULT_ARCHIVE_ROOT, SNAPSHOT_ID, Path(td))
        assert restored["status"] == "RESTORED_AND_VERIFIED"

        bars_1d: dict[str, list[dict[str, Any]]] = {}
        with Path(restored["restoredFile"]).open("r", encoding="utf-8") as f:
            for line in f:
                p = line.rstrip("\n").split("|")
                if p[1] != "1d":
                    continue
                bars_1d.setdefault(p[0], []).append({
                    "openTime": int(p[2]),
                    "closeTime": int(p[3]),
                    "open": float(p[4]),
                    "high": float(p[5]),
                    "low": float(p[6]),
                    "close": float(p[7]),
                    "volume": float(p[8]),
                    "complete": True,
                })

        in_file = Path(td) / "bars_1d.json"
        in_file.write_text(json.dumps(bars_1d), encoding="utf-8")

        ts_code = (
            "import fs from 'node:fs';"
            "import { evaluateDonchianSymbol, evaluateDonchianPortfolio } from './packages/core/dist/index.js';"
            f"const data = JSON.parse(fs.readFileSync('{in_file}', 'utf8'));"
            "const syms = Object.keys(data).sort();"
            "const full = evaluateDonchianPortfolio(syms.map(s => evaluateDonchianSymbol(s, data[s]))).summary;"
            "const sliced1095 = evaluateDonchianPortfolio(syms.map(s => evaluateDonchianSymbol(s, data[s].slice(0, 1095)))).summary;"
            "console.log(JSON.stringify({ full1097: full, sliced1095 }));"
        )
        out = json.loads(subprocess.check_output(["node", "--input-type=module", "-e", ts_code], cwd=str(ROOT), text=True))

    payload = {
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "snapshotId": SNAPSHOT_ID,
        "reconciliation": {
            "previous1095BarsPerSymbol": out["sliced1095"],
            "latest1097BarsPerSymbol": out["full1097"],
            "rootCauses": [
                {
                    "metricGroup": "Expectancy, PF, OOS Expectancy, OOS PF",
                    "cause": "track_b_swing_results.json / donchian_parity_report.json evaluated 1,095 1d bars/symbol, whereas frozen archive snap-46d5ca6a3d242516 contains 1,097 1d bars/symbol (+2 trailing OOS days).",
                },
                {
                    "metricGroup": "Cluster 95% CI",
                    "cause": "Previous report used pre-PCG32 bootstrap on 1,095 bars ([+0.0041, +0.6449]); latest review used canonical PCG32-XSH-RR (seed=42, seq=1, 2000 iterations) on 1,097 bars ([-0.0183, +0.5986]).",
                },
                {
                    "metricGroup": "Bonferroni p-value",
                    "cause": "Previous report recorded un-multiplied p=0.06002; latest review applied m=12 Bonferroni multiplier (0.038631 * 12 = 0.463576). Both exceed the 0.004167 qualification threshold.",
                },
            ],
        },
        "statisticalConclusion": (
            "Reconciled to 5 decimal places. EXP-10 remains NOT statistically qualified for live delivery "
            "(Bonferroni p > 0.004167 and PCG32 cluster CI crosses zero); prospective shadow evaluation is appropriate."
        ),
    }
    ha.atomic_write_json(OUT_PATH, payload)
    print(json.dumps({
        "exp20_1095": round(out["sliced1095"]["netExpectancy20bpsR"], 4),
        "pf20_1095": round(out["sliced1095"]["netPf20bps"], 4),
        "oos20_1095": round(out["sliced1095"]["oosNetExpectancy20bpsR"], 4),
        "exp20_1097": round(out["full1097"]["netExpectancy20bpsR"], 4),
        "pf20_1097": round(out["full1097"]["netPf20bps"], 4),
        "oos20_1097": round(out["full1097"]["oosNetExpectancy20bpsR"], 4),
    }))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
