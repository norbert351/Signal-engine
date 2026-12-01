#!/usr/bin/env python3
"""
Audit 1: Independent Archive Verifier, Multi-Snapshot, Corruption & Restoration Audit.
- Independent verifier does NOT call historical_archive.verify_archive_snapshot.
- Never mutates or deletes production archive objects in data/research-archive/.
"""

from __future__ import annotations

import hashlib
import json
import os
import subprocess
import sys
import tempfile
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

import historical_archive as ha

OUT_DIR = ROOT / "research" / "historical_evidence_independent_audit"


def independent_verify_snapshot(archive_root: Path, snapshot_id: str) -> dict[str, Any]:
    """Standalone verifier independent of historical_archive.verify_archive_snapshot."""
    base = archive_root.resolve()
    mp = (base / "manifests" / f"{snapshot_id}.json").resolve()
    if base not in mp.parents:
        return {"snapshotId": snapshot_id, "status": "CORRUPT", "reason": "PATH_TRAVERSAL"}
    if not mp.exists():
        return {"snapshotId": snapshot_id, "status": "INCOMPLETE", "reason": "MANIFEST_NOT_FOUND"}
    try:
        manifest = json.loads(mp.read_text(encoding="utf-8"))
    except Exception:
        return {"snapshotId": snapshot_id, "status": "CORRUPT", "reason": "INVALID_JSON"}

    meta = json.dumps(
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
    if hashlib.sha256(meta.encode("utf-8")).hexdigest() != manifest.get("snapshotChecksum"):
        return {"snapshotId": snapshot_id, "status": "CORRUPT", "reason": "SNAPSHOT_CHECKSUM_MISMATCH"}

    objs = manifest.get("archiveObjects") or []
    if not objs:
        return {"snapshotId": snapshot_id, "status": "INCOMPLETE", "reason": "NO_ARCHIVE_OBJECTS"}

    seen_refs: set[str] = set()
    for obj in objs:
        rel = str(obj.get("objectPath", ""))
        if rel in seen_refs:
            return {"snapshotId": snapshot_id, "status": "CORRUPT", "reason": "DUPLICATE_OBJECT_REFERENCE"}
        seen_refs.add(rel)
        op = (base / rel).resolve()
        if base not in op.parents or op.is_symlink():
            return {"snapshotId": snapshot_id, "status": "CORRUPT", "reason": "OBJECT_PATH_ESCAPE"}
        if not op.exists():
            return {"snapshotId": snapshot_id, "status": "MISSING_OBJECT", "reason": f"Missing {rel}"}

        comp_sha = hashlib.sha256(op.read_bytes()).hexdigest()
        if comp_sha != obj.get("compressedChecksum"):
            return {"snapshotId": snapshot_id, "status": "CORRUPT", "reason": "COMPRESSED_CHECKSUM_MISMATCH"}

        p = subprocess.Popen(["zstd", "-d", "-q", "-c", str(op)], stdout=subprocess.PIPE, stderr=subprocess.PIPE)
        assert p.stdout is not None
        content_h = hashlib.sha256()
        count = 0
        prev_key: tuple[str, str, int] | None = None
        syms: set[str] = set()
        tfs: set[str] = set()
        st_counts: dict[str, int] = {}
        for line_b in p.stdout:
            content_h.update(line_b)
            try:
                parts = line_b.decode("utf-8").rstrip("\n").split("|")
            except UnicodeDecodeError:
                p.kill()
                p.wait()
                return {"snapshotId": snapshot_id, "status": "CORRUPT", "reason": "NON_UTF8"}
            if len(parts) < 10:
                p.kill()
                p.wait()
                return {"snapshotId": snapshot_id, "status": "CORRUPT", "reason": "MALFORMED_LINE"}
            key = (parts[0], parts[1], int(parts[2]))
            if prev_key is not None and key <= prev_key:
                p.kill()
                p.wait()
                return {"snapshotId": snapshot_id, "status": "CORRUPT", "reason": "ORDER_OR_DUPLICATE_VIOLATION"}
            prev_key = key
            syms.add(parts[0])
            tfs.add(parts[1])
            st = f"{parts[0]}:{parts[1]}"
            st_counts[st] = st_counts.get(st, 0) + 1
            count += 1
        p.wait()
        if p.returncode != 0:
            return {"snapshotId": snapshot_id, "status": "CORRUPT", "reason": "ZSTD_FAILED"}
        if content_h.hexdigest() != manifest.get("canonicalContentChecksum"):
            return {"snapshotId": snapshot_id, "status": "CORRUPT", "reason": "CONTENT_CHECKSUM_MISMATCH"}
        if count != manifest.get("totalCandleCount"):
            return {"snapshotId": snapshot_id, "status": "CORRUPT", "reason": "COUNT_MISMATCH"}
        if sorted(syms) != manifest.get("symbolUniverse") or sorted(tfs) != manifest.get("timeframes"):
            return {"snapshotId": snapshot_id, "status": "CORRUPT", "reason": "METADATA_MISMATCH"}
        if st_counts != manifest.get("countsBySymbolTimeframe"):
            return {"snapshotId": snapshot_id, "status": "CORRUPT", "reason": "SYMBOL_TF_COUNT_MISMATCH"}

    return {
        "snapshotId": snapshot_id,
        "status": "VERIFIED",
        "totalCandleCount": manifest["totalCandleCount"],
        "canonicalContentChecksum": manifest["canonicalContentChecksum"],
    }


def _make_candles(sym: str, tf: str, start_ms: int, count: int, price_offset: float = 0.0) -> list[dict[str, Any]]:
    p_ms = 3_600_000 if tf == "1h" else (900_000 if tf == "15m" else 14_400_000)
    out = []
    for i in range(count):
        ts = start_ms + i * p_ms
        base = 100.0 + i * 0.5 + price_offset
        out.append({
            "symbol": sym,
            "timeframe": tf,
            "openTimestamp": ts,
            "closeTimestamp": ts + p_ms - 1,
            "openDecimal": f"{base:.12f}",
            "highDecimal": f"{base + 1.25:.12f}",
            "lowDecimal": f"{base - 0.75:.12f}",
            "closeDecimal": f"{base + 0.4:.12f}",
            "volumeDecimal": f"{1234.56789 + i:.12f}",
            "isComplete": True,
        })
    return out


def run_audit() -> dict[str, Any]:
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    # 1. Verify existing production archive snapshot independently
    prod_sid = "snap-46d5ca6a3d242516"
    prod_verifier_res = ha.verify_archive_snapshot(ha.DEFAULT_ARCHIVE_ROOT, prod_sid)
    indep_verifier_res = independent_verify_snapshot(ha.DEFAULT_ARCHIVE_ROOT, prod_sid)
    prod_health = ha.archive_health_report(ha.DEFAULT_ARCHIVE_ROOT)

    # 2. Controlled multi-snapshot scenarios in isolated temporary archive
    with tempfile.TemporaryDirectory(prefix="audit1_arch_") as td:
        root = Path(td)
        base_candles = (
            _make_candles("BTCUSDT", "1h", 1700000000000, 10)
            + _make_candles("ETHUSDT", "1h", 1700000000000, 10)
            + _make_candles("SOLUSDT", "15m", 1700000000000, 10)
        )
        m1 = ha.create_archive_snapshot(root, "ds-initial", base_candles, min_free_gb=0.01)
        m2 = ha.create_archive_snapshot(root, "ds-duplicate-content", base_candles, min_free_gb=0.01)
        m3 = ha.create_archive_snapshot(
            root, "ds-added-candles", base_candles + _make_candles("BTCUSDT", "1h", 1700000000000 + 10 * 3_600_000, 3), min_free_gb=0.01
        )
        m4 = ha.create_archive_snapshot(
            root,
            "ds-corrected-candles",
            _make_candles("BTCUSDT", "1h", 1700000000000, 10, price_offset=0.1)
            + _make_candles("ETHUSDT", "1h", 1700000000000, 10)
            + _make_candles("SOLUSDT", "15m", 1700000000000, 10),
            min_free_gb=0.01,
        )
        m5 = ha.create_archive_snapshot(
            root, "ds-diff-universe", _make_candles("ADAUSDT", "4h", 1700000000000, 8), min_free_gb=0.01
        )

        snapshots_summary = []
        for label, m in [("s1_initial", m1), ("s2_identical_dedup", m2), ("s3_added", m3), ("s4_corrected", m4), ("s5_diff_universe", m5)]:
            pv = ha.verify_archive_snapshot(root, m["snapshotId"])
            iv = independent_verify_snapshot(root, m["snapshotId"])
            snapshots_summary.append({
                "scenario": label,
                "snapshotId": m["snapshotId"],
                "contentChecksum": m["canonicalContentChecksum"],
                "deduplicated": m["archiveObjects"][0]["deduplicated"],
                "candleCount": m["totalCandleCount"],
                "prodVerifierStatus": pv["status"],
                "indepVerifierStatus": iv["status"],
                "verifiersAgree": pv["status"] == iv["status"],
            })

        # 3. Restore 3 independent snapshots & test missing-index recovery
        (root / "indexes" / "archive-index.json").unlink(missing_ok=True)
        rebuilt_idx = ha.rebuild_archive_index(root)
        restorations = []
        for idx_i, m in enumerate([m1, m3, m5], start=1):
            r_dir = root / f"restore_{idx_i}"
            res = ha.restore_archive_snapshot(root, m["snapshotId"], r_dir)
            lines = Path(res["restoredFile"]).read_text(encoding="utf-8").splitlines()
            restorations.append({
                "snapshotId": m["snapshotId"],
                "status": res["status"],
                "restoredRowCount": res["restoredRowCount"],
                "expectedRowCount": m["totalCandleCount"],
                "checksumMatch": res["canonicalContentChecksum"] == m["canonicalContentChecksum"],
                "exactLineCountMatch": len(lines) == m["totalCandleCount"],
            })

        # 4. Corruption & interruption tests in separate isolated copies
        corruption_cases: list[dict[str, Any]] = []

        def _test_corrupt(name: str, setup_fn) -> None:
            with tempfile.TemporaryDirectory(prefix="audit1_cor_") as ctd:
                cr = Path(ctd)
                mc = ha.create_archive_snapshot(cr, "ds-cor", base_candles, min_free_gb=0.01)
                sid = mc["snapshotId"]
                setup_fn(cr, mc)
                pv = ha.verify_archive_snapshot(cr, sid)
                iv = independent_verify_snapshot(cr, sid)
                corruption_cases.append({
                    "case": name,
                    "prodStatus": pv["status"],
                    "prodReason": pv.get("reason"),
                    "indepStatus": iv["status"],
                    "indepReason": iv.get("reason"),
                    "neverVerified": pv["status"] != "VERIFIED" and iv["status"] != "VERIFIED",
                })

        def _flip_one_byte(cr: Path, mc: dict[str, Any]) -> None:
            op = cr / mc["archiveObjects"][0]["objectPath"]
            os.chmod(op, 0o644)
            b = bytearray(op.read_bytes())
            b[-5] ^= 0xFF
            op.write_bytes(bytes(b))

        def _truncate_obj(cr: Path, mc: dict[str, Any]) -> None:
            op = cr / mc["archiveObjects"][0]["objectPath"]
            os.chmod(op, 0o644)
            b = op.read_bytes()
            op.write_bytes(b[: max(1, len(b) // 2)])

        def _missing_obj(cr: Path, mc: dict[str, Any]) -> None:
            op = cr / mc["archiveObjects"][0]["objectPath"]
            os.chmod(op, 0o644)
            op.unlink()

        def _tamper_manifest_checksum(cr: Path, mc: dict[str, Any]) -> None:
            mp = cr / "manifests" / f"{mc['snapshotId']}.json"
            os.chmod(mp, 0o644)
            d = json.loads(mp.read_text())
            d["snapshotChecksum"] = "0" * 64
            mp.write_text(json.dumps(d))

        def _tamper_symbol_metadata(cr: Path, mc: dict[str, Any]) -> None:
            mp = cr / "manifests" / f"{mc['snapshotId']}.json"
            os.chmod(mp, 0o644)
            d = json.loads(mp.read_text())
            d["symbolUniverse"] = ["FAKEUSDT"]
            mp.write_text(json.dumps(d))

        def _duplicate_obj_ref(cr: Path, mc: dict[str, Any]) -> None:
            mp = cr / "manifests" / f"{mc['snapshotId']}.json"
            os.chmod(mp, 0o644)
            d = json.loads(mp.read_text())
            d["archiveObjects"] = [d["archiveObjects"][0], d["archiveObjects"][0]]
            mp.write_text(json.dumps(d))

        def _wrong_record_count(cr: Path, mc: dict[str, Any]) -> None:
            mp = cr / "manifests" / f"{mc['snapshotId']}.json"
            os.chmod(mp, 0o644)
            d = json.loads(mp.read_text())
            d["totalCandleCount"] = 999999
            mp.write_text(json.dumps(d))

        def _invalid_zstd(cr: Path, mc: dict[str, Any]) -> None:
            op = cr / mc["archiveObjects"][0]["objectPath"]
            os.chmod(op, 0o644)
            bad = b"not-valid-zstd-stream"
            op.write_bytes(bad)
            mp = cr / "manifests" / f"{mc['snapshotId']}.json"
            os.chmod(mp, 0o644)
            d = json.loads(mp.read_text())
            d["archiveObjects"][0]["compressedChecksum"] = hashlib.sha256(bad).hexdigest()
            mp.write_text(json.dumps(d))

        _test_corrupt("one_byte_object_corruption", _flip_one_byte)
        _test_corrupt("truncated_compressed_object", _truncate_obj)
        _test_corrupt("missing_object", _missing_obj)
        _test_corrupt("invalid_snapshot_checksum", _tamper_manifest_checksum)
        _test_corrupt("incorrect_symbol_metadata", _tamper_symbol_metadata)
        _test_corrupt("duplicate_object_reference", _duplicate_obj_ref)
        _test_corrupt("incorrect_record_count", _wrong_record_count)
        _test_corrupt("invalid_compressed_content", _invalid_zstd)

        # Interrupted archive creation & interrupted restoration
        with tempfile.TemporaryDirectory(prefix="audit1_int_") as itd:
            ir = Path(itd)
            interrupted_create = False
            try:
                ha.create_archive_snapshot(ir, "ds-int", base_candles, min_free_gb=0.01, interrupt_after_staging=True)
            except InterruptedError:
                interrupted_create = True
            published_after_interrupt = len(list((ir / "manifests").glob("*.json")))

            m_ok = ha.create_archive_snapshot(ir, "ds-ok", base_candles, min_free_gb=0.01)
            r_dir = ir / "restore_int"
            interrupted_restore = False
            try:
                ha.restore_archive_snapshot(ir, m_ok["snapshotId"], r_dir, interrupt_after_partial=True)
            except InterruptedError:
                interrupted_restore = True
            partial_files = [p.name for p in r_dir.glob("*") if not p.name.startswith(".tmp_")]

            # Quarantine test on corrupt snapshot
            _flip_one_byte(ir, m_ok)
            q_res = ha.quarantine_corrupt_snapshot(ir, m_ok["snapshotId"])

    multi_report = {
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "productionSnapshot": {
            "snapshotId": prod_sid,
            "prodVerifier": prod_verifier_res,
            "independentVerifier": indep_verifier_res,
            "verifiersAgree": prod_verifier_res["status"] == indep_verifier_res["status"] == "VERIFIED",
            "archiveHealth": prod_health,
        },
        "controlledSnapshots": snapshots_summary,
        "indexRebuildCount": rebuilt_idx["snapshotCount"],
    }
    corruption_report = {
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "corruptionCases": corruption_cases,
        "allDetected": all(c["neverVerified"] for c in corruption_cases),
        "interruptedCreation": {
            "raisedInterruptedError": interrupted_create,
            "publishedManifestsAfterInterrupt": published_after_interrupt,
        },
        "interruptedRestoration": {
            "raisedInterruptedError": interrupted_restore,
            "nonTempFilesLeft": partial_files,
        },
        "quarantineResult": q_res,
    }
    restoration_report = {
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "restorations": restorations,
        "allRestoredAndVerified": all(r["status"] == "RESTORED_AND_VERIFIED" and r["checksumMatch"] for r in restorations),
    }

    ha.atomic_write_json(OUT_DIR / "archive_multi_snapshot_audit.json", multi_report)
    ha.atomic_write_json(OUT_DIR / "archive_corruption_tests.json", corruption_report)
    ha.atomic_write_json(OUT_DIR / "archive_restoration_audit.json", restoration_report)
    print(json.dumps({
        "prodAgree": multi_report["productionSnapshot"]["verifiersAgree"],
        "controlledSnapshots": len(snapshots_summary),
        "allCorruptionDetected": corruption_report["allDetected"],
        "allRestored": restoration_report["allRestoredAndVerified"],
    }))
    return 0


if __name__ == "__main__":
    raise SystemExit(run_audit())
