#!/usr/bin/env python3
"""
Phase G: Archive-Only Historical Validation & Qualification Gates for Original & External Strategies.
- Restores snap-46d5ca6a3d242516 (zero live DB reads).
- Evaluates all 5 strategies in packages/core/dist/index.js using next-bar-open causal fills,
  20bps & 30bps + 1bps/8h funding, TRAIN/VAL/OOS splits, cluster-adjusted PCG32 bootstrap,
  Bonferroni multiple-testing, and strategy overlap/correlation against EXP-10 Donchian.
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

import historical_archive as ha
import run_trade_evidence_programme as rtep

OUT_DIR = ROOT / "research" / "strategy_intelligence_catalogue"
SNAPSHOT_ID = "snap-46d5ca6a3d242516"


def _normal_cdf(z: float) -> float:
    return 0.5 * (1.0 + math.erf(z / math.sqrt(2.0)))


def main() -> int:
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    with tempfile.TemporaryDirectory(prefix="strat_cat_val_") as td:
        restored = ha.restore_archive_snapshot(ha.DEFAULT_ARCHIVE_ROOT, SNAPSHOT_ID, Path(td))
        assert restored["status"] == "RESTORED_AND_VERIFIED"

        bars_by_sym_tf: dict[str, dict[str, list[dict[str, Any]]]] = {}
        with Path(restored["restoredFile"]).open("r", encoding="utf-8") as f:
            for line in f:
                p = line.rstrip("\n").split("|")
                sym, tf = p[0], p[1]
                if tf not in ("4h", "1d"):
                    continue
                bars_by_sym_tf.setdefault(tf, {}).setdefault(sym, []).append({
                    "openTime": int(p[2]),
                    "closeTime": int(p[3]),
                    "open": float(p[4]),
                    "high": float(p[5]),
                    "low": float(p[6]),
                    "close": float(p[7]),
                    "volume": float(p[8]),
                    "complete": True,
                })

        data_file = Path(td) / "bars_4h_1d.json"
        data_file.write_text(json.dumps(bars_by_sym_tf), encoding="utf-8")

        ts_runner = (
            "import fs from 'node:fs';"
            "import { STRATEGY_CATALOGUE_META, evaluateCatalogueStrategyAtBar, donchianEmaSeries, evaluateDonchianSymbol, evaluateDonchianPortfolio, runCanonicalClusterBootstrap } from './packages/core/dist/index.js';"
            f"const data = JSON.parse(fs.readFileSync('{data_file}', 'utf8'));"
            "const syms = Object.keys(data['1d']).sort();"
            "const htfTrend = {};"
            "for (const s of syms) {"
            "  const dBars = data['1d'][s];"
            "  const closes = dBars.map(b => b.close);"
            "  const e20 = donchianEmaSeries(closes, 20);"
            "  const e50 = donchianEmaSeries(closes, 50);"
            "  htfTrend[s] = dBars.map((b, i) => ({ t: b.openTime, dir: e20[i] > e50[i] ? 'LONG' : (e20[i] < e50[i] ? 'SHORT' : 'NEUTRAL') }));"
            "}"
            "function getHtf(sym, ts) {"
            "  const arr = htfTrend[sym] || [];"
            "  let cur = 'NEUTRAL';"
            "  for (const x of arr) { if (x.t <= ts) cur = x.dir; else break; }"
            "  return cur;"
            "}"
            "function splitOf(ts, bars) {"
            "  const tMin = bars[0].openTime; const tMax = bars[bars.length - 1].openTime;"
            "  const frac = (ts - tMin) / Math.max(1, tMax - tMin);"
            "  return frac < 0.6 ? 'TRAIN' : (frac < 0.8 ? 'VAL' : 'OOS');"
            "}"
            "const out = [];"
            "for (const meta of STRATEGY_CATALOGUE_META) {"
            "  const tf = meta.timeframe;"
            "  const raw = [];"
            "  for (const sym of syms) {"
            "    const bars = data[tf][sym] || [];"
            "    let cooldownUntil = 0;"
            "    for (let i = meta.minBarsRequired; i < bars.length - 1; i++) {"
            "      if (bars[i].openTime < cooldownUntil) continue;"
            "      const sig = evaluateCatalogueStrategyAtBar(meta.strategyId, sym, bars, i, getHtf(sym, bars[i].openTime));"
            "      if (!sig) continue;"
            "      const entryBar = bars[i + 1];"
            "      const entry = entryBar.open;"
            "      const risk = Math.abs(sig.entryPrice - sig.stopLoss);"
            "      if (risk <= 1e-12) continue;"
            "      const sl = sig.direction === 'LONG' ? entry - risk : entry + risk;"
            "      const tp = sig.direction === 'LONG' ? entry + risk * sig.riskRewardRatio : entry - risk * sig.riskRewardRatio;"
            "      let exitPrice = entry; let exitTime = entryBar.openTime; let exitReason = 'TIME'; let grossR = 0;"
            "      const maxHold = tf === '1d' ? 45 : 60;"
            "      for (let j = i + 1; j < Math.min(bars.length, i + 1 + maxHold); j++) {"
            "        const b = bars[j];"
            "        const hitSl = sig.direction === 'LONG' ? b.low <= sl : b.high >= sl;"
            "        const hitTp = sig.direction === 'LONG' ? b.high >= tp : b.low <= tp;"
            "        if (hitSl && hitTp) { exitPrice = sl; exitTime = b.openTime; exitReason = 'AMBIGUOUS_SL'; grossR = -1; break; }"
            "        if (hitSl) { exitPrice = sl; exitTime = b.openTime; exitReason = 'SL'; grossR = -1; break; }"
            "        if (hitTp) { exitPrice = tp; exitTime = b.openTime; exitReason = 'TP'; grossR = sig.riskRewardRatio; break; }"
            "        exitPrice = b.close; exitTime = b.openTime;"
            "        grossR = sig.direction === 'LONG' ? (b.close - entry) / risk : (entry - b.close) / risk;"
            "      }"
            "      const stopPct = risk / entry;"
            "      const holdBars = Math.max(1, Math.round((exitTime - entryBar.openTime) / (tf === '1d' ? 86400_000 : 14400_000)) + 1);"
            "      const cost20 = (0.0020 * 2 + 0.0001 * holdBars * (tf === '1d' ? 3 : 1.5)) / stopPct;"
            "      const cost30 = (0.0030 * 2 + 0.0001 * holdBars * (tf === '1d' ? 3 : 1.5)) / stopPct;"
            "      raw.push({ symbol: sym, direction: sig.direction, entryTime: entryBar.openTime, exitTime, split: splitOf(entryBar.openTime, bars), grossR, netR20: grossR - cost20, netR30: grossR - cost30 });"
            "      cooldownUntil = exitTime;"
            "    }"
            "  }"
            "  raw.sort((a, b) => a.entryTime - b.entryTime || a.symbol.localeCompare(b.symbol));"
            "  const capped = []; let active = [];"
            "  for (const t of raw) {"
            "    active = active.filter(a => a.exitTime > t.entryTime);"
            "    if (active.length >= 5) continue;"
            "    if (active.filter(a => a.direction === t.direction).length >= 2) continue;"
            "    capped.push(t); active.push(t);"
            "  }"
            "  out.push({ meta, rawCount: raw.length, capped });"
            "}"
            "const donch = evaluateDonchianPortfolio(syms.map(s => evaluateDonchianSymbol(s, data['1d'][s]))).cappedTrades.map(t => ({ symbol: t.symbol, direction: t.direction, entryTime: t.entryTime }));"
            "console.log(JSON.stringify({ strategies: out, donchianTrades: donch }));"
        )
        res_raw = subprocess.check_output(["node", "--input-type=module", "-e", ts_runner], cwd=str(ROOT), text=True)
        res_data = json.loads(res_raw)

    donch_keys = {(t["symbol"], t["direction"], t["entryTime"] // 86_400_000) for t in res_data["donchianTrades"]}
    summaries: list[dict[str, Any]] = []

    for item in res_data["strategies"]:
        meta = item["meta"]
        capped = item["capped"]
        r20 = [t["netR20"] for t in capped]
        r30 = [t["netR30"] for t in capped]
        oos20 = [t["netR20"] for t in capped if t["split"] == "OOS"]
        train20 = [t["netR20"] for t in capped if t["split"] == "TRAIN"]
        val20 = [t["netR20"] for t in capped if t["split"] == "VAL"]

        def _pf(xs: list[float]) -> float:
            pos = sum(x for x in xs if x > 0)
            neg = abs(sum(x for x in xs if x < 0))
            return round(pos / neg, 4) if neg > 1e-9 else (99.0 if pos > 0 else 0.0)

        def _dd(xs: list[float]) -> float:
            eq = 100.0
            pk = 100.0
            mdd = 0.0
            for x in xs:
                eq *= (1.0 + x * 0.01)
                if eq > pk:
                    pk = eq
                dd = (pk - eq) / pk * 100.0
                if dd > mdd:
                    mdd = dd
            return round(mdd, 2)

        # Cluster bootstrap by 3-day direction bucket
        clusters_map: dict[str, list[float]] = {}
        for t in capped:
            ck = f"{t['entryTime'] // (3 * 86_400_000)}_{t['direction']}"
            clusters_map.setdefault(ck, []).append(t["netR20"])
        import evidence_reliability as er
        boot = er.run_canonical_cluster_bootstrap(list(clusters_map.values()), seed=42, seq=1, iterations=2000)
        mean20 = round(sum(r20) / len(r20), 4) if r20 else 0.0
        mean30 = round(sum(r30) / len(r30), 4) if r30 else 0.0
        oos_mean = round(sum(oos20) / len(oos20), 4) if oos20 else 0.0
        pf_all = _pf(r20)
        pf_oos = _pf(oos20)
        dd_all = _dd(r20)

        se = boot["standardError"] or 1e-9
        z = mean20 / se if r20 else 0.0
        bonf_p = min(1.0, (1.0 - _normal_cdf(z)) * 5) if r20 else 1.0

        # Overlap with EXP-10 Donchian (same symbol, direction, +/- 1 day)
        ov = 0
        for t in capped:
            day = t["entryTime"] // 86_400_000
            if any((t["symbol"], t["direction"], day + d) in donch_keys for d in (-1, 0, 1)):
                ov += 1
        overlap_pct = round(ov / len(capped) * 100.0, 2) if capped else 0.0

        # Strict qualification gate check
        if len(capped) < 100 or len(oos20) < 30:
            qual_status = "INSUFFICIENT_EVIDENCE"
        elif oos_mean > 0 and pf_oos >= 1.15 and pf_all >= 1.0 and dd_all <= 20.0 and (boot["lowerBound"] or -1) > 0 and bonf_p <= 0.004167:
            qual_status = "QUALIFIED"
        elif mean20 > 0 and pf_all >= 1.05 and dd_all <= 20.0:
            qual_status = "RETAIN_FOR_FURTHER_RESEARCH"
        else:
            qual_status = "RETIRED_FROM_ACTIVE_RESEARCH"

        summaries.append({
            "strategyId": meta["strategyId"],
            "originType": meta["originType"],
            "timeframe": meta["timeframe"],
            "sourceRepo": meta["sourceRepo"],
            "license": meta["license"],
            "rawTrades": item["rawCount"],
            "acceptedTrades": len(capped),
            "trainTrades": len(train20),
            "valTrades": len(val20),
            "oosTrades": len(oos20),
            "netExpectancy20bpsR": mean20,
            "netExpectancy30bpsR": mean30,
            "overallPf20bps": pf_all,
            "oosNetExpectancy20bpsR": oos_mean,
            "oosPf20bps": pf_oos,
            "maxDrawdownPct": dd_all,
            "clusterCount": boot["clusterCount"],
            "clusterCi95": [boot["lowerBound"], boot["upperBound"]],
            "bonferroniPValue": round(bonf_p, 6),
            "overlapWithExp10Pct": overlap_pct,
            "qualificationStatus": qual_status,
        })

    payload = {
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "snapshotId": SNAPSHOT_ID,
        "liveDatabaseConsulted": False,
        "strategies": summaries,
    }
    ha.atomic_write_json(OUT_DIR / "catalogue_validation_results.json", payload)
    print(json.dumps([
        {
            "id": s["strategyId"],
            "n": s["acceptedTrades"],
            "oos": s["oosTrades"],
            "exp20": s["netExpectancy20bpsR"],
            "oosExp": s["oosNetExpectancy20bpsR"],
            "oosPf": s["oosPf20bps"],
            "dd": s["maxDrawdownPct"],
            "ovExp10": s["overlapWithExp10Pct"],
            "status": s["qualificationStatus"],
        }
        for s in summaries
    ], indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
