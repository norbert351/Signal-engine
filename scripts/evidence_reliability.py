#!/usr/bin/env python3
"""
Immutable Historical Market-Data Snapshots, Excursion Boundary Intervals (v2),
and Deterministic PCG32-XSH-RR Bootstrap (exact bit-for-bit parity with TypeScript).
"""

from __future__ import annotations

import hashlib
import json
import math
from typing import Any

MASK64 = 0xFFFFFFFFFFFFFFFF
MASK32 = 0xFFFFFFFF
PCG_MULT = 6364136223846793005


class Pcg32:
    """Exact 32-bit PCG-XSH-RR PRNG matching packages/core/src/pcg32-bootstrap.ts."""

    def __init__(self, seed: int = 42, seq: int = 1) -> None:
        self.state = 0
        self.inc = ((seq << 1) | 1) & MASK64
        self.next_uint32()
        self.state = (self.state + (seed & MASK64)) & MASK64
        self.next_uint32()

    def next_uint32(self) -> int:
        oldstate = self.state
        self.state = (oldstate * PCG_MULT + self.inc) & MASK64
        xorshifted = (((oldstate >> 18) ^ oldstate) >> 27) & MASK32
        rot = oldstate >> 59
        return ((xorshifted >> rot) | (xorshifted << ((-rot) & 31))) & MASK32

    def next_float(self) -> float:
        return self.next_uint32() / 4294967296.0

    def next_bounded(self, bound: int) -> int:
        if bound <= 0:
            raise ValueError(f"PCG32 bound must be positive, got {bound}")
        b = bound & MASK32
        threshold = (-b & MASK32) % b
        while True:
            r = self.next_uint32()
            if r >= threshold:
                return r % b


def canonical_percentile(sorted_vals: list[float], q: float) -> float | None:
    n = len(sorted_vals)
    if n == 0 or q < 0.0 or q > 1.0:
        return None
    if n == 1:
        return sorted_vals[0]
    idx = (n - 1) * q
    lo = math.floor(idx)
    hi = math.ceil(idx)
    frac = idx - lo
    return sorted_vals[lo] * (1.0 - frac) + sorted_vals[hi] * frac


def run_canonical_cluster_bootstrap(
    clusters: list[list[float]],
    seed: int = 42,
    seq: int = 1,
    iterations: int = 1000,
    confidence_level: float = 0.95,
) -> dict[str, Any]:
    non_empty = [g for g in clusters if len(g) > 0]
    c_count = len(non_empty)
    if c_count == 0 or iterations <= 0:
        return {
            "prngAlgorithm": "PCG32-XSH-RR",
            "prngVersion": "pcg32-v1",
            "bootstrapSpecVersion": "boot-v1",
            "seed": seed,
            "seq": seq,
            "iterations": iterations,
            "clusterCount": c_count,
            "confidenceLevel": confidence_level,
            "mean": None,
            "standardError": None,
            "lowerBound": None,
            "upperBound": None,
            "sampledIndicesPreview": [],
        }

    rng = Pcg32(seed, seq)
    sampled_preview: list[int] = []
    boot_means: list[float] = []
    for _ in range(iterations):
        s, cnt = 0.0, 0
        for _ in range(c_count):
            idx = rng.next_bounded(c_count)
            if len(sampled_preview) < 16:
                sampled_preview.append(idx)
            grp = non_empty[idx]
            s += sum(grp)
            cnt += len(grp)
        boot_means.append(s / cnt if cnt else 0.0)

    boot_means.sort()
    boot_avg = sum(boot_means) / len(boot_means)
    se = (
        math.sqrt(sum((m - boot_avg) ** 2 for m in boot_means) / (len(boot_means) - 1))
        if len(boot_means) > 1
        else 0.0
    )
    alpha = (1.0 - confidence_level) / 2.0
    lo = canonical_percentile(boot_means, alpha)
    hi = canonical_percentile(boot_means, 1.0 - alpha)
    return {
        "prngAlgorithm": "PCG32-XSH-RR",
        "prngVersion": "pcg32-v1",
        "bootstrapSpecVersion": "boot-v1",
        "seed": seed,
        "seq": seq,
        "iterations": iterations,
        "clusterCount": c_count,
        "confidenceLevel": confidence_level,
        "mean": round(boot_avg, 6),
        "standardError": round(se, 6),
        "lowerBound": round(lo, 6) if lo is not None else None,
        "upperBound": round(hi, 6) if hi is not None else None,
        "sampledIndicesPreview": sampled_preview,
    }


def create_snapshot_manifest(
    source_dataset: str,
    candles_by_sym_tf: dict[tuple[str, str], list[Any]],
    period_ms_map: dict[str, int],
    created_at: str,
    boundaries: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Computes deterministic SHA-256 content & snapshot manifest checksums over sorted (sym, tf, open_ms)."""
    content_hash = hashlib.sha256()
    counts: dict[str, int] = {}
    syms = sorted({sym for sym, _ in candles_by_sym_tf.keys()})
    tfs = sorted({tf for _, tf in candles_by_sym_tf.keys()})
    first_ts: int | None = None
    last_ts: int | None = None
    total_candles = 0
    missing_count = 0

    for sym in syms:
        for tf in tfs:
            bars = candles_by_sym_tf.get((sym, tf), [])
            if not bars:
                continue
            ordered = sorted(bars, key=lambda b: b.open_ms)
            p_ms = period_ms_map[tf]
            counts[f"{sym}:{tf}"] = len(ordered)
            total_candles += len(ordered)
            if first_ts is None or ordered[0].open_ms < first_ts:
                first_ts = ordered[0].open_ms
            if last_ts is None or ordered[-1].open_ms > last_ts:
                last_ts = ordered[-1].open_ms
            for i, b in enumerate(ordered):
                if i > 0 and (b.open_ms - ordered[i - 1].open_ms) > p_ms:
                    missing_count += ((b.open_ms - ordered[i - 1].open_ms) // p_ms) - 1
                line = f"{sym}|{tf}|{b.open_ms}|{b.open_ms + p_ms - 1}|{b.open:.12f}|{b.high:.12f}|{b.low:.12f}|{b.close:.12f}|{b.volume:.12f}|1\n"
                content_hash.update(line.encode("utf-8"))

    content_checksum = content_hash.hexdigest()
    meta_payload = json.dumps(
        {
            "snapshotVersion": "snap-v1",
            "canonicalizationVersion": "canon-dec-v1",
            "sourceDataset": source_dataset,
            "symbolUniverse": syms,
            "timeframes": tfs,
            "firstCandleTimestamp": first_ts,
            "lastCandleTimestamp": last_ts,
            "countsBySymbolTimeframe": counts,
            "contentChecksum": content_checksum,
            "evaluationBoundaries": boundaries,
        },
        sort_keys=True,
    )
    snapshot_checksum = hashlib.sha256(meta_payload.encode("utf-8")).hexdigest()
    return {
        "snapshotId": f"snap-{snapshot_checksum[:16]}",
        "snapshotVersion": "snap-v1",
        "canonicalizationVersion": "canon-dec-v1",
        "sourceQueryVersion": "query-v1",
        "createdAt": created_at,
        "sourceDataset": source_dataset,
        "snapshotStatus": "FROZEN_IMMUTABLE",
        "symbolUniverse": syms,
        "timeframes": tfs,
        "firstCandleTimestamp": first_ts,
        "lastCandleTimestamp": last_ts,
        "countsBySymbolTimeframe": counts,
        "totalUniqueCompleteCandles": total_candles,
        "missingCandleCount": missing_count,
        "contentChecksum": content_checksum,
        "snapshotChecksum": snapshot_checksum,
        "evaluationBoundaries": boundaries,
    }
