#!/usr/bin/env python3
"""
Immutable Content-Addressed Historical Candle Archive
- Layout: data/research-archive/{objects/sha256/<ab>/<hash>.jsonl.zst, manifests/, indexes/, staging/, quarantine/}
- Streaming zstd compression & SHA-256 verification (contentChecksum + compressedChecksum)
- Path-traversal & symlink guard, disk reserve preflight, atomic rename, read-only permissions
- Zero automatic deletion; dry-run orphan/retention reporting only
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import shutil
import subprocess
import sys
import tempfile
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Iterable

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_ARCHIVE_ROOT = ROOT / "data" / "research-archive"
MIN_FREE_DISK_GB = 4.0


def safe_resolve_under(base: Path, rel: str | Path) -> Path:
    base_resolved = base.resolve()
    target = (base_resolved / rel).resolve()
    if target != base_resolved and base_resolved not in target.parents:
        raise ValueError(f"Path traversal blocked: {rel} escapes {base_resolved}")
    if target.is_symlink():
        raise ValueError(f"Symlink blocked in archive: {target}")
    return target


def check_disk_reserve(path: Path, min_free_gb: float = MIN_FREE_DISK_GB) -> dict[str, Any]:
    path.mkdir(parents=True, exist_ok=True)
    usage = shutil.disk_usage(path)
    free_gb = round(usage.free / (1024**3), 2)
    return {
        "ok": free_gb >= min_free_gb,
        "freeGb": free_gb,
        "minRequiredGb": min_free_gb,
        "totalGb": round(usage.total / (1024**3), 2),
    }


def zstd_version() -> str:
    try:
        out = subprocess.check_output(["zstd", "--version"], text=True, stderr=subprocess.STDOUT).strip()
        return out
    except Exception:
        return "zstd-unknown"


def atomic_write_json(target: Path, payload: Any, readonly: bool = False) -> None:
    target.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp_name = tempfile.mkstemp(prefix=".tmp_arch_", suffix=".json", dir=str(target.parent))
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            f.write(json.dumps(payload, indent=2) + "\n")
            f.flush()
            os.fsync(f.fileno())
        os.replace(tmp_name, target)
        if readonly:
            os.chmod(target, 0o444)
    except Exception:
        if os.path.exists(tmp_name):
            os.unlink(tmp_name)
        raise


def ensure_archive_layout(archive_root: Path) -> None:
    for sub in ("objects/sha256", "manifests", "indexes", "staging", "quarantine"):
        (archive_root / sub).mkdir(parents=True, exist_ok=True)


def canonical_candle_line(c: dict[str, Any]) -> str:
    return (
        f"{c['symbol']}|{c['timeframe']}|{int(c['openTimestamp'])}|{int(c['closeTimestamp'])}|"
        f"{c['openDecimal']}|{c['highDecimal']}|{c['lowDecimal']}|{c['closeDecimal']}|"
        f"{c['volumeDecimal']}|{'1' if c.get('isComplete', True) else '0'}\n"
    )


def create_archive_snapshot(
    archive_root: Path,
    source_dataset: str,
    candles: Iterable[dict[str, Any]],
    evaluation_boundaries: dict[str, Any] | None = None,
    source_query_version: str = "query-v1",
    min_free_gb: float = MIN_FREE_DISK_GB,
    interrupt_after_staging: bool = False,
) -> dict[str, Any]:
    ensure_archive_layout(archive_root)
    disk = check_disk_reserve(archive_root, min_free_gb)
    if not disk["ok"]:
        raise RuntimeError(f"Insufficient disk reserve: {disk}")

    job_id = uuid.uuid4().hex[:12]
    staging_dir = archive_root / "staging" / job_id
    staging_dir.mkdir(parents=True, exist_ok=True)

    dedup: dict[tuple[str, str, int], dict[str, Any]] = {}
    dup_count = 0
    inc_count = 0
    for c in candles:
        if not c.get("isComplete", True):
            inc_count += 1
            continue
        key = (str(c["symbol"]), str(c["timeframe"]), int(c["openTimestamp"]))
        if key in dedup:
            dup_count += 1
            continue
        dedup[key] = c

    ordered = [dedup[k] for k in sorted(dedup.keys())]
    counts_sym: dict[str, int] = {}
    counts_tf: dict[str, int] = {}
    counts_sym_tf: dict[str, int] = {}
    first_ts: int | None = None
    last_ts: int | None = None
    uncompressed_bytes = 0

    staged_jsonl = staging_dir / "candles.canonical.jsonl"
    content_hasher = hashlib.sha256()
    with staged_jsonl.open("wb") as f:
        for c in ordered:
            line = canonical_candle_line(c).encode("utf-8")
            content_hasher.update(line)
            f.write(line)
            uncompressed_bytes += len(line)
            sym, tf, oms = c["symbol"], c["timeframe"], int(c["openTimestamp"])
            counts_sym[sym] = counts_sym.get(sym, 0) + 1
            counts_tf[tf] = counts_tf.get(tf, 0) + 1
            counts_sym_tf[f"{sym}:{tf}"] = counts_sym_tf.get(f"{sym}:{tf}", 0) + 1
            if first_ts is None or oms < first_ts:
                first_ts = oms
            if last_ts is None or oms > last_ts:
                last_ts = oms

    content_checksum = content_hasher.hexdigest()
    staged_zst = staging_dir / f"{content_checksum}.jsonl.zst"
    with staged_jsonl.open("rb") as src, staged_zst.open("wb") as dst:
        proc = subprocess.run(["zstd", "-3", "-q", "-c"], stdin=src, stdout=dst, check=True)
    staged_jsonl.unlink(missing_ok=True)

    if interrupt_after_staging:
        # Simulate crash before publishing object or manifest
        raise InterruptedError(f"Simulated interruption in staging/{job_id}")

    obj_hasher = hashlib.sha256()
    with staged_zst.open("rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            obj_hasher.update(chunk)
    compressed_checksum = obj_hasher.hexdigest()
    compressed_bytes = staged_zst.stat().st_size

    # Verify decompression matches content_checksum before publishing
    verify_hasher = hashlib.sha256()
    p_dec = subprocess.Popen(["zstd", "-d", "-q", "-c", str(staged_zst)], stdout=subprocess.PIPE)
    assert p_dec.stdout is not None
    for chunk in iter(lambda: p_dec.stdout.read(1024 * 1024), b""):
        verify_hasher.update(chunk)
    p_dec.wait()
    if p_dec.returncode != 0 or verify_hasher.hexdigest() != content_checksum:
        raise RuntimeError("Staged archive verification failed before publish")

    rel_obj = f"objects/sha256/{content_checksum[:2]}/{content_checksum}.jsonl.zst"
    obj_target = safe_resolve_under(archive_root, rel_obj)
    obj_target.parent.mkdir(parents=True, exist_ok=True)
    deduplicated = False
    if obj_target.exists():
        # Verify existing content-addressed object before trusting deduplication
        existing_hasher = hashlib.sha256()
        p_ex = subprocess.Popen(["zstd", "-d", "-q", "-c", str(obj_target)], stdout=subprocess.PIPE, stderr=subprocess.PIPE)
        assert p_ex.stdout is not None
        for chunk in iter(lambda: p_ex.stdout.read(1024 * 1024), b""):
            existing_hasher.update(chunk)
        p_ex.wait()
        if p_ex.returncode == 0 and existing_hasher.hexdigest() == content_checksum:
            deduplicated = True
            ex_comp = hashlib.sha256()
            with obj_target.open("rb") as ef:
                for chunk in iter(lambda: ef.read(1024 * 1024), b""):
                    ex_comp.update(chunk)
            compressed_checksum = ex_comp.hexdigest()
            compressed_bytes = obj_target.stat().st_size
            staged_zst.unlink(missing_ok=True)
        else:
            # Quarantine corrupt existing object before replacing with verified staged object
            q_dir = archive_root / "quarantine"
            q_dir.mkdir(parents=True, exist_ok=True)
            q_name = f"corrupt_{content_checksum[:16]}_{uuid.uuid4().hex[:8]}.jsonl.zst"
            os.replace(obj_target, q_dir / q_name)
            os.replace(staged_zst, obj_target)
            os.chmod(obj_target, 0o444)
    else:
        os.replace(staged_zst, obj_target)
        os.chmod(obj_target, 0o444)

    shutil.rmtree(staging_dir, ignore_errors=True)

    now_iso = datetime.now(timezone.utc).isoformat()
    syms = sorted(counts_sym.keys())
    tfs = sorted(counts_tf.keys())
    meta_for_id = json.dumps(
        {
            "snapshotVersion": "arch-snap-v1",
            "canonicalizationVersion": "canon-dec-v1",
            "sourceDataset": source_dataset,
            "symbolUniverse": syms,
            "timeframes": tfs,
            "firstCandleTimestamp": first_ts,
            "lastCandleTimestamp": last_ts,
            "countsBySymbolTimeframe": counts_sym_tf,
            "contentChecksum": content_checksum,
            "evaluationBoundaries": evaluation_boundaries,
        },
        sort_keys=True,
    )
    snapshot_checksum = hashlib.sha256(meta_for_id.encode("utf-8")).hexdigest()
    snapshot_id = f"snap-{snapshot_checksum[:16]}"

    manifest = {
        "snapshotId": snapshot_id,
        "snapshotSchemaVersion": "arch-snap-v1",
        "createdAt": now_iso,
        "datasetIdentity": source_dataset,
        "sourceTableOrExportIdentity": source_dataset,
        "symbolUniverse": syms,
        "timeframes": tfs,
        "firstCandleTimestamp": first_ts,
        "lastCandleTimestamp": last_ts,
        "candleCountsPerSymbol": counts_sym,
        "candleCountsPerTimeframe": counts_tf,
        "countsBySymbolTimeframe": counts_sym_tf,
        "totalCandleCount": len(ordered),
        "canonicalContentChecksum": content_checksum,
        "snapshotChecksum": snapshot_checksum,
        "archiveObjects": [
            {
                "objectPath": rel_obj,
                "contentChecksum": content_checksum,
                "compressedChecksum": compressed_checksum,
                "compressedBytes": compressed_bytes,
                "uncompressedBytes": uncompressed_bytes,
                "deduplicated": deduplicated,
            }
        ],
        "compressionAlgorithm": "zstd",
        "compressionVersion": zstd_version(),
        "canonicalSerializationVersion": "canon-dec-v1",
        "candleOrderingConvention": "symbol,timeframe,openTimestamp",
        "duplicateCount": dup_count,
        "incompleteCount": inc_count,
        "closedCandleStatus": "COMPLETE_ONLY",
        "sourceExtractionVersion": source_query_version,
        "evaluationBoundaries": evaluation_boundaries,
        "snapshotCreationStatus": "PUBLISHED",
        "restorationVerificationStatus": "PENDING_VERIFICATION",
    }

    manifest_path = safe_resolve_under(archive_root, f"manifests/{snapshot_id}.json")
    if not manifest_path.exists():
        atomic_write_json(manifest_path, manifest, readonly=True)
    rebuild_archive_index(archive_root)
    return json.loads(manifest_path.read_text())


def rebuild_archive_index(archive_root: Path) -> dict[str, Any]:
    ensure_archive_layout(archive_root)
    manifests_dir = archive_root / "manifests"
    snapshots = []
    for mp in sorted(manifests_dir.glob("*.json")):
        try:
            m = json.loads(mp.read_text())
            snapshots.append({
                "snapshotId": m.get("snapshotId"),
                "createdAt": m.get("createdAt"),
                "totalCandleCount": m.get("totalCandleCount"),
                "canonicalContentChecksum": m.get("canonicalContentChecksum"),
                "snapshotChecksum": m.get("snapshotChecksum"),
                "manifestFile": f"manifests/{mp.name}",
            })
        except Exception:
            continue
    idx = {
        "rebuiltAt": datetime.now(timezone.utc).isoformat(),
        "snapshotCount": len(snapshots),
        "snapshots": snapshots,
    }
    atomic_write_json(archive_root / "indexes" / "archive-index.json", idx)
    return idx


def _compute_snapshot_checksum(manifest: dict[str, Any]) -> str:
    meta_for_id = json.dumps(
        {
            "snapshotVersion": manifest.get("snapshotSchemaVersion", "arch-snap-v1"),
            "canonicalizationVersion": manifest.get("canonicalSerializationVersion", "canon-dec-v1"),
            "sourceDataset": manifest.get("datasetIdentity"),
            "symbolUniverse": manifest.get("symbolUniverse"),
            "timeframes": manifest.get("timeframes"),
            "firstCandleTimestamp": manifest.get("firstCandleTimestamp"),
            "lastCandleTimestamp": manifest.get("lastCandleTimestamp"),
            "countsBySymbolTimeframe": manifest.get("countsBySymbolTimeframe"),
            "contentChecksum": manifest.get("canonicalContentChecksum"),
            "evaluationBoundaries": manifest.get("evaluationBoundaries"),
        },
        sort_keys=True,
    )
    return hashlib.sha256(meta_for_id.encode("utf-8")).hexdigest()


def verify_archive_snapshot(archive_root: Path, snapshot_id: str) -> dict[str, Any]:
    try:
        mp = safe_resolve_under(archive_root, f"manifests/{snapshot_id}.json")
    except ValueError as e:
        return {"snapshotId": snapshot_id, "status": "CORRUPT", "reason": str(e)}

    if not mp.exists():
        return {"snapshotId": snapshot_id, "status": "INCOMPLETE", "reason": "MANIFEST_NOT_FOUND"}

    try:
        manifest = json.loads(mp.read_text())
    except Exception:
        return {"snapshotId": snapshot_id, "status": "CORRUPT", "reason": "INVALID_MANIFEST_JSON"}

    if manifest.get("snapshotChecksum") != _compute_snapshot_checksum(manifest):
        return {"snapshotId": snapshot_id, "status": "CORRUPT", "reason": "SNAPSHOT_CHECKSUM_MISMATCH"}

    objs = manifest.get("archiveObjects") or []
    if not objs:
        return {"snapshotId": snapshot_id, "status": "INCOMPLETE", "reason": "NO_ARCHIVE_OBJECTS"}

    seen_paths: set[str] = set()
    for obj in objs:
        obj_rel = str(obj.get("objectPath", ""))
        if obj_rel in seen_paths:
            return {"snapshotId": snapshot_id, "status": "CORRUPT", "reason": "DUPLICATE_OBJECT_REFERENCE"}
        seen_paths.add(obj_rel)
        try:
            op = safe_resolve_under(archive_root, obj_rel)
        except ValueError as e:
            return {"snapshotId": snapshot_id, "status": "CORRUPT", "reason": str(e)}
        if not op.exists():
            return {"snapshotId": snapshot_id, "status": "MISSING_OBJECT", "reason": f"Missing {obj_rel}"}

        comp_hasher = hashlib.sha256()
        with op.open("rb") as f:
            for chunk in iter(lambda: f.read(1024 * 1024), b""):
                comp_hasher.update(chunk)
        if comp_hasher.hexdigest() != obj["compressedChecksum"]:
            return {"snapshotId": snapshot_id, "status": "CORRUPT", "reason": "COMPRESSED_CHECKSUM_MISMATCH"}

        content_hasher = hashlib.sha256()
        p_dec = subprocess.Popen(["zstd", "-d", "-q", "-c", str(op)], stdout=subprocess.PIPE, stderr=subprocess.PIPE)
        assert p_dec.stdout is not None
        line_count = 0
        prev_key: tuple[str, str, int] | None = None
        seen_syms: set[str] = set()
        seen_tfs: set[str] = set()
        seen_sym_tf: dict[str, int] = {}
        for raw_line in p_dec.stdout:
            content_hasher.update(raw_line)
            try:
                parts = raw_line.decode("utf-8").rstrip("\n").split("|")
            except UnicodeDecodeError:
                p_dec.kill()
                p_dec.wait()
                return {"snapshotId": snapshot_id, "status": "CORRUPT", "reason": "NON_UTF8_CANONICAL_LINE"}
            if len(parts) < 10:
                p_dec.kill()
                p_dec.wait()
                return {"snapshotId": snapshot_id, "status": "CORRUPT", "reason": "MALFORMED_CANONICAL_LINE"}
            cur_key = (parts[0], parts[1], int(parts[2]))
            if prev_key is not None and cur_key <= prev_key:
                p_dec.kill()
                p_dec.wait()
                return {"snapshotId": snapshot_id, "status": "CORRUPT", "reason": "ORDER_OR_DUPLICATE_VIOLATION"}
            prev_key = cur_key
            seen_syms.add(parts[0])
            seen_tfs.add(parts[1])
            st_key = f"{parts[0]}:{parts[1]}"
            seen_sym_tf[st_key] = seen_sym_tf.get(st_key, 0) + 1
            line_count += 1
        p_dec.wait()
        if p_dec.returncode != 0:
            return {"snapshotId": snapshot_id, "status": "CORRUPT", "reason": "ZSTD_DECOMPRESSION_FAILED"}
        if content_hasher.hexdigest() != manifest["canonicalContentChecksum"]:
            return {"snapshotId": snapshot_id, "status": "CORRUPT", "reason": "CONTENT_CHECKSUM_MISMATCH"}
        if line_count != manifest["totalCandleCount"]:
            return {"snapshotId": snapshot_id, "status": "CORRUPT", "reason": f"COUNT_MISMATCH:{line_count}!={manifest['totalCandleCount']}"}
        if sorted(seen_syms) != manifest.get("symbolUniverse") or sorted(seen_tfs) != manifest.get("timeframes"):
            return {"snapshotId": snapshot_id, "status": "CORRUPT", "reason": "SYMBOL_OR_TIMEFRAME_METADATA_MISMATCH"}
        if seen_sym_tf != manifest.get("countsBySymbolTimeframe"):
            return {"snapshotId": snapshot_id, "status": "CORRUPT", "reason": "SYMBOL_TIMEFRAME_COUNT_MISMATCH"}

    return {
        "snapshotId": snapshot_id,
        "status": "VERIFIED",
        "totalCandleCount": manifest["totalCandleCount"],
        "canonicalContentChecksum": manifest["canonicalContentChecksum"],
        "verifiedAt": datetime.now(timezone.utc).isoformat(),
    }


def quarantine_corrupt_snapshot(archive_root: Path, snapshot_id: str) -> dict[str, Any]:
    ver = verify_archive_snapshot(archive_root, snapshot_id)
    if ver["status"] == "VERIFIED":
        return {"snapshotId": snapshot_id, "quarantined": False, "reason": "SNAPSHOT_IS_VERIFIED"}
    q_dir = archive_root / "quarantine" / f"{snapshot_id}_{uuid.uuid4().hex[:8]}"
    q_dir.mkdir(parents=True, exist_ok=True)
    mp = archive_root / "manifests" / f"{snapshot_id}.json"
    moved: list[str] = []
    if mp.exists():
        shutil.copy2(mp, q_dir / mp.name)
        os.chmod(mp, 0o644)
        mp.unlink()
        moved.append(f"manifests/{mp.name}")
    rebuild_archive_index(archive_root)
    return {"snapshotId": snapshot_id, "quarantined": True, "quarantineDir": str(q_dir), "moved": moved, "verification": ver}


def restore_archive_snapshot(
    archive_root: Path,
    snapshot_id: str,
    target_dir: Path,
    interrupt_after_partial: bool = False,
) -> dict[str, Any]:
    ver = verify_archive_snapshot(archive_root, snapshot_id)
    if ver["status"] != "VERIFIED":
        return {"snapshotId": snapshot_id, "status": "RESTORATION_FAILED", "verification": ver}

    manifest = json.loads((archive_root / "manifests" / f"{snapshot_id}.json").read_text())
    target_dir.mkdir(parents=True, exist_ok=True)
    out_jsonl = target_dir / f"{snapshot_id}.restored.jsonl"
    obj_path = safe_resolve_under(archive_root, manifest["archiveObjects"][0]["objectPath"])

    fd, tmp_name = tempfile.mkstemp(prefix=".tmp_restore_", suffix=".jsonl", dir=str(target_dir))
    tmp_path = Path(tmp_name)
    hasher = hashlib.sha256()
    row_count = 0
    try:
        with os.fdopen(fd, "wb") as out_f:
            p_dec = subprocess.Popen(["zstd", "-d", "-q", "-c", str(obj_path)], stdout=subprocess.PIPE)
            assert p_dec.stdout is not None
            for line in p_dec.stdout:
                hasher.update(line)
                out_f.write(line)
                row_count += 1
                if interrupt_after_partial and row_count >= 1:
                    p_dec.kill()
                    p_dec.wait()
                    raise InterruptedError("Simulated restoration interruption")
            p_dec.wait()
            out_f.flush()
            os.fsync(out_f.fileno())

        if hasher.hexdigest() != manifest["canonicalContentChecksum"] or row_count != manifest["totalCandleCount"]:
            tmp_path.unlink(missing_ok=True)
            return {"snapshotId": snapshot_id, "status": "RESTORATION_FAILED", "reason": "POST_RESTORE_CHECKSUM_MISMATCH"}

        os.replace(tmp_path, out_jsonl)
    except Exception:
        tmp_path.unlink(missing_ok=True)
        raise

    return {
        "snapshotId": snapshot_id,
        "status": "RESTORED_AND_VERIFIED",
        "restoredFile": str(out_jsonl),
        "restoredRowCount": row_count,
        "canonicalContentChecksum": hasher.hexdigest(),
        "restoredAt": datetime.now(timezone.utc).isoformat(),
    }


def archive_health_report(archive_root: Path) -> dict[str, Any]:
    ensure_archive_layout(archive_root)
    manifests = list((archive_root / "manifests").glob("*.json"))
    referenced_objs: set[str] = set()
    verified_count = 0
    corrupt_count = 0
    missing_count = 0
    total_uncompressed = 0

    for mp in manifests:
        sid = mp.stem
        v = verify_archive_snapshot(archive_root, sid)
        if v["status"] == "VERIFIED":
            verified_count += 1
        elif v["status"] == "MISSING_OBJECT":
            missing_count += 1
        else:
            corrupt_count += 1
        m = json.loads(mp.read_text())
        for obj in m.get("archiveObjects") or []:
            referenced_objs.add(obj["objectPath"])
            total_uncompressed += int(obj.get("uncompressedBytes") or 0)

    all_objs = list((archive_root / "objects" / "sha256").rglob("*.jsonl.zst"))
    total_compressed = sum(p.stat().st_size for p in all_objs)
    orphans = [
        str(p.relative_to(archive_root))
        for p in all_objs
        if str(p.relative_to(archive_root)) not in referenced_objs
    ]
    ratio = round(total_uncompressed / total_compressed, 2) if total_compressed > 0 else 0.0
    disk = check_disk_reserve(archive_root)

    return {
        "checkedAt": datetime.now(timezone.utc).isoformat(),
        "totalSnapshots": len(manifests),
        "verifiedSnapshots": verified_count,
        "corruptSnapshots": corrupt_count,
        "missingObjectSnapshots": missing_count,
        "totalArchiveObjects": len(all_objs),
        "referencedObjects": len(referenced_objs),
        "orphanedObjects": orphans,
        "orphanedCount": len(orphans),
        "totalCompressedBytes": total_compressed,
        "estimatedUncompressedBytes": total_uncompressed,
        "compressionRatio": ratio,
        "disk": disk,
        "cleanupDryRunNotice": "Operator authorization required; zero automatic deletions.",
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Signal Engine Immutable Historical Candle Archive CLI")
    sub = parser.add_subparsers(dest="cmd", required=True)
    sub.add_parser("health")
    sub.add_parser("rebuild-index")
    p_ver = sub.add_parser("verify")
    p_ver.add_argument("--snapshot-id", required=True)
    p_res = sub.add_parser("restore")
    p_res.add_argument("--snapshot-id", required=True)
    p_res.add_argument("--target-dir", required=True)
    args = parser.parse_args(argv)

    if args.cmd == "health":
        print(json.dumps(archive_health_report(DEFAULT_ARCHIVE_ROOT), indent=2))
        return 0
    if args.cmd == "rebuild-index":
        print(json.dumps(rebuild_archive_index(DEFAULT_ARCHIVE_ROOT), indent=2))
        return 0
    if args.cmd == "verify":
        res = verify_archive_snapshot(DEFAULT_ARCHIVE_ROOT, args.snapshot_id)
        print(json.dumps(res, indent=2))
        return 0 if res["status"] == "VERIFIED" else 1
    if args.cmd == "restore":
        res = restore_archive_snapshot(DEFAULT_ARCHIVE_ROOT, args.snapshot_id, Path(args.target_dir))
        print(json.dumps(res, indent=2))
        return 0 if res["status"] == "RESTORED_AND_VERIFIED" else 1
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
