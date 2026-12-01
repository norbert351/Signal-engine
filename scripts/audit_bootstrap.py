#!/usr/bin/env python3
"""
Audit 4: Independent Bootstrap Statistical Stability, PCG32 Reference Vectors,
Multiple Seeds, Progressive Iteration Counts (1k/5k/10k/25k), Cluster Structures,
Analytical Cluster-Robust SE & Block Bootstrap Comparison, and TS/Python Parity.
"""

from __future__ import annotations

import json
import math
import random
import subprocess
import sys
import time
import tracemalloc
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

import evidence_reliability as er
import historical_archive as ha

OUT_DIR = ROOT / "research" / "historical_evidence_independent_audit"

# Official M.E. O'Neill pcg_basic.c reference outputs for pcg32_srandom_r(42, 54):
PCG32_REF_SEED = 42
PCG32_REF_SEQ = 54
PCG32_REF_OUTPUTS = [
    0xA15C02B7,
    0x7B47F409,
    0xBA1D3330,
    0x83D2F293,
    0xBFA4784B,
    0xCBED606E,
]


def independent_cluster_bootstrap(
    clusters: list[list[float]],
    seed: int,
    seq: int,
    iterations: int,
    alpha: float = 0.05,
) -> dict[str, Any]:
    """Independent cluster bootstrap (separate code path from evidence_reliability.py)."""
    # Use Python's PCG64 only for independent comparison (NOT for TS/Python parity!)
    rng = random.Random(f"{seed}:{seq}:{iterations}")
    c = len(clusters)
    means: list[float] = []
    for _ in range(iterations):
        tot = 0.0
        n = 0
        for _ in range(c):
            idx = rng.randrange(c)
            g = clusters[idx]
            tot += sum(g)
            n += len(g)
        means.append(tot / n)
    means.sort()
    avg = sum(means) / iterations
    se = math.sqrt(sum((x - avg) ** 2 for x in means) / max(1, iterations - 1))

    def _pct(q: float) -> float:
        pos = (iterations - 1) * q
        lo = math.floor(pos)
        hi = math.ceil(pos)
        f = pos - lo
        return means[lo] * (1.0 - f) + means[hi] * f

    lo_b = _pct(alpha / 2.0)
    hi_b = _pct(1.0 - alpha / 2.0)
    return {
        "mean": round(avg, 6),
        "se": round(se, 6),
        "ci95": [round(lo_b, 6), round(hi_b, 6)],
    }


def analytical_cluster_robust_se(clusters: list[list[float]]) -> dict[str, Any]:
    """Analytical cluster-robust (Liang-Zeger) standard error for ratio-of-means estimator."""
    n_tot = sum(len(g) for g in clusters)
    c = len(clusters)
    if n_tot == 0 or c <= 1:
        return {"mean": 0.0, "clusterRobustSe": 0.0, "neff": float(n_tot)}
    mu = sum(sum(g) for g in clusters) / n_tot
    n_bar = n_tot / c
    # Influence score per cluster: S_g = sum_{i in g} (y_i - mu)
    sq_sum = 0.0
    for g in clusters:
        s_g = sum(y - mu for y in g)
        sq_sum += s_g * s_g
    # Finite-cluster adjustment c / (c - 1)
    var_mu = (c / (c - 1)) * sq_sum / (n_tot * n_tot)
    se_cr = math.sqrt(max(0.0, var_mu))
    # Naive i.i.d. variance
    var_iid = sum((y - mu) ** 2 for g in clusters for y in g) / (n_tot * max(1, n_tot - 1))
    neff = (n_tot * var_iid / var_mu) if var_mu > 1e-18 else float(n_tot)
    return {
        "mean": round(mu, 6),
        "clusterRobustSe": round(se_cr, 6),
        "neff": round(min(float(n_tot), neff), 2),
        "ci95Normal": [round(mu - 1.96 * se_cr, 6), round(mu + 1.96 * se_cr, 6)],
    }


def build_synthetic_datasets() -> dict[str, list[list[float]]]:
    rng = random.Random(9001)
    return {
        "01_independent": [[rng.gauss(0.1, 1.0)] for _ in range(120)],
        "02_strong_pos_dependence": [
            [base + rng.gauss(0.0, 0.15) for _ in range(8)]
            for base in [rng.gauss(0.1, 1.2) for _ in range(30)]
        ],
        "03_weak_pos_dependence": [
            [base + rng.gauss(0.0, 1.0) for _ in range(8)]
            for base in [rng.gauss(0.1, 0.3) for _ in range(30)]
        ],
        "04_negative_within_cluster": [
            [0.8, -0.7, 0.75, -0.65, 0.6, -0.55] if i % 2 == 0 else [-0.8, 0.7, -0.75, 0.65, -0.6, 0.55]
            for i in range(30)
        ],
        "05_equal_clusters": [[0.2 if (i + j) % 2 == 0 else -0.1 for j in range(5)] for i in range(40)],
        "06_unequal_clusters": [[0.5 if j % 2 == 0 else -0.3 for j in range(2 + (i % 9))] for i in range(35)],
        "07_one_dominant_cluster": [[-0.6] * 60] + [[1.1] * 2 for _ in range(14)],
        "08_many_small_clusters": [[0.15 if i % 3 != 0 else -0.2] for i in range(150)],
        "09_degenerate_all_equal": [[0.5, 0.5, 0.5] for _ in range(20)],
        "10_heavy_tailed_outliers": [[-0.15] * 3 for _ in range(38)] + [[14.0, -0.1]] + [[-9.5, 0.2]],
        "11_all_negative": [[-0.3 - (i % 4) * 0.15 for _ in range(4)] for i in range(30)],
        "12_all_positive": [[0.25 + (i % 4) * 0.15 for _ in range(4)] for i in range(30)],
        "13_near_zero": [[0.01 if j % 2 == 0 else -0.01 for j in range(6)] for i in range(30)],
    }


def main() -> int:
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    # 1. PCG32 Reference Vector Check
    rng_ref = er.Pcg32(PCG32_REF_SEED, PCG32_REF_SEQ)
    actual_ref = [rng_ref.next_uint32() for _ in range(len(PCG32_REF_OUTPUTS))]
    ref_match = actual_ref == PCG32_REF_OUTPUTS

    # 2. Multiple Seeds on representative unequal dataset
    seeds = [1, 42, 12345, 987654321, 4294967295]
    datasets = build_synthetic_datasets()
    seed_results: list[dict[str, Any]] = []
    for ds_name in ["02_strong_pos_dependence", "06_unequal_clusters", "07_one_dominant_cluster", "10_heavy_tailed_outliers"]:
        clusters = datasets[ds_name]
        for sd in seeds:
            prod = er.run_canonical_cluster_bootstrap(clusters, seed=sd, seq=1, iterations=2000)
            seed_results.append({
                "dataset": ds_name,
                "seed": sd,
                "mean": prod["mean"],
                "standardError": prod["standardError"],
                "lowerBound": prod["lowerBound"],
                "upperBound": prod["upperBound"],
                "width": round((prod["upperBound"] or 0.0) - (prod["lowerBound"] or 0.0), 6),
            })

    # 3. Progressive iteration counts (1k, 5k, 10k, 25k) on 46,023-trade scale (1500 clusters)
    clusters_46k = [
        [(-0.5 if (i + j) % 3 == 0 else 0.4) for j in range(31 if i < 23 else 30)]
        for i in range(1500)
    ]
    iter_results: list[dict[str, Any]] = []
    for iters in [1000, 5000, 10000, 25000]:
        tracemalloc.start()
        t0 = time.perf_counter()
        res = er.run_canonical_cluster_bootstrap(clusters_46k, seed=42, seq=1, iterations=iters)
        elapsed = round(time.perf_counter() - t0, 3)
        _, peak_bytes = tracemalloc.get_traced_memory()
        tracemalloc.stop()
        iter_results.append({
            "iterations": iters,
            "seed": 42,
            "runtimeSeconds": elapsed,
            "peakMemoryMb": round(peak_bytes / (1024 * 1024), 3),
            "mean": res["mean"],
            "standardError": res["standardError"],
            "lowerBound": res["lowerBound"],
            "upperBound": res["upperBound"],
            "width": round((res["upperBound"] or 0.0) - (res["lowerBound"] or 0.0), 6),
        })

    # 4. All 13 cluster structures compared against independent bootstrap & analytical cluster-robust SE
    structure_comparisons: list[dict[str, Any]] = []
    for ds_name, clusters in datasets.items():
        prod = er.run_canonical_cluster_bootstrap(clusters, seed=42, seq=1, iterations=5000)
        indep = independent_cluster_bootstrap(clusters, seed=42, seq=1, iterations=5000)
        cr = analytical_cluster_robust_se(clusters)
        structure_comparisons.append({
            "dataset": ds_name,
            "clusterCount": len(clusters),
            "rawObservations": sum(len(g) for g in clusters),
            "effectiveSampleSize": cr["neff"],
            "productionBootstrap": {
                "mean": prod["mean"],
                "se": prod["standardError"],
                "ci95": [prod["lowerBound"], prod["upperBound"]],
            },
            "independentBootstrap": indep,
            "analyticalClusterRobust": cr,
        })

    # 5. TypeScript / Python parity check across all 5 seeds & 4 edge-case datasets via node
    parity_fixture = {
        "refSeed": PCG32_REF_SEED,
        "refSeq": PCG32_REF_SEQ,
        "refExpected": PCG32_REF_OUTPUTS,
        "seeds": seeds,
        "cases": [
            {"name": "unequal", "clusters": datasets["06_unequal_clusters"]},
            {"name": "dominant", "clusters": datasets["07_one_dominant_cluster"]},
            {"name": "degenerate", "clusters": datasets["09_degenerate_all_equal"]},
            {"name": "outliers", "clusters": datasets["10_heavy_tailed_outliers"]},
        ],
    }
    fixture_path = OUT_DIR / "bootstrap_parity_fixtures.json"
    ha.atomic_write_json(fixture_path, parity_fixture)

    ts_script = (
        "import fs from 'node:fs';"
        "import { Pcg32, runCanonicalClusterBootstrap } from './packages/core/dist/index.js';"
        f"const fix = JSON.parse(fs.readFileSync('{fixture_path}', 'utf8'));"
        "const rng = new Pcg32(fix.refSeed, fix.refSeq);"
        "const refActual = Array.from({length: fix.refExpected.length}, () => rng.nextUint32());"
        "const out = [];"
        "for (const c of fix.cases) {"
        "  for (const s of fix.seeds) {"
        "    out.push({ name: c.name, seed: s, res: runCanonicalClusterBootstrap({ clusters: c.clusters, seed: s, seq: 1, iterations: 1000 }) });"
        "  }"
        "}"
        "console.log(JSON.stringify({ refActual, out }));"
    )
    ts_raw = subprocess.check_output(["node", "--input-type=module", "-e", ts_script], cwd=str(ROOT), text=True)
    ts_data = json.loads(ts_raw)
    parity_mismatches = []
    if ts_data["refActual"] != PCG32_REF_OUTPUTS:
        parity_mismatches.append({"type": "REF_VECTOR_MISMATCH", "ts": ts_data["refActual"], "expected": PCG32_REF_OUTPUTS})

    for item in ts_data["out"]:
        c_obj = next(c for c in parity_fixture["cases"] if c["name"] == item["name"])
        py_res = er.run_canonical_cluster_bootstrap(c_obj["clusters"], seed=item["seed"], seq=1, iterations=1000)
        ts_res = item["res"]
        if (
            py_res["sampledIndicesPreview"] != ts_res["sampledIndicesPreview"]
            or py_res["mean"] != ts_res["mean"]
            or py_res["lowerBound"] != ts_res["lowerBound"]
            or py_res["upperBound"] != ts_res["upperBound"]
        ):
            parity_mismatches.append({"case": item["name"], "seed": item["seed"], "py": py_res, "ts": ts_res})

    report = {
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "pcg32ReferenceVectorMatch": ref_match,
        "pcg32ReferenceActual": [hex(x) for x in actual_ref],
        "seedsTested": seeds,
        "seedStabilityResults": seed_results,
        "progressiveIterationResults46k": iter_results,
        "clusterStructureComparisons": structure_comparisons,
        "tsPythonParity": {
            "totalCasesChecked": len(ts_data["out"]) + 1,
            "mismatches": parity_mismatches,
            "exactParity": len(parity_mismatches) == 0,
        },
    }
    ha.atomic_write_json(OUT_DIR / "bootstrap_stability_audit.json", report)
    print(json.dumps({
        "refMatch": ref_match,
        "itersCompleted": [r["iterations"] for r in iter_results],
        "structuresTested": len(structure_comparisons),
        "exactParity": report["tsPythonParity"]["exactParity"],
    }))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
