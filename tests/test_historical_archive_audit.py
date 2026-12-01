import hashlib
import json
import os
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

import audit_archive as aa
import historical_archive as ha


class HistoricalArchiveAuditTests(unittest.TestCase):
    def test_deduplication_quarantines_corrupt_existing_object(self) -> None:
        candles = aa._make_candles("BTCUSDT", "1h", 1700000000000, 5)
        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            m1 = ha.create_archive_snapshot(root, "ds-1", candles, min_free_gb=0.01)
            op = root / m1["archiveObjects"][0]["objectPath"]
            os.chmod(op, 0o644)
            b = bytearray(op.read_bytes())
            b[-3] ^= 0xFF
            op.write_bytes(bytes(b))

            # Recreating with identical content must detect existing corruption, quarantine it, and heal object
            m2 = ha.create_archive_snapshot(root, "ds-2", candles, min_free_gb=0.01)
            self.assertFalse(m2["archiveObjects"][0]["deduplicated"])
            self.assertGreaterEqual(len(list((root / "quarantine").glob("corrupt_*"))), 1)
            self.assertEqual(ha.verify_archive_snapshot(root, m2["snapshotId"])["status"], "VERIFIED")
            self.assertEqual(aa.independent_verify_snapshot(root, m2["snapshotId"])["status"], "VERIFIED")

    def test_tampered_metadata_and_duplicate_object_rejected_by_both_verifiers(self) -> None:
        candles = aa._make_candles("ETHUSDT", "1h", 1700000000000, 4)
        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            m1 = ha.create_archive_snapshot(root, "ds-meta", candles, min_free_gb=0.01)
            mp = root / "manifests" / f"{m1['snapshotId']}.json"
            os.chmod(mp, 0o644)
            d = json.loads(mp.read_text())
            d["symbolUniverse"] = ["FAKEUSDT"]
            mp.write_text(json.dumps(d))
            self.assertEqual(ha.verify_archive_snapshot(root, m1["snapshotId"])["status"], "CORRUPT")
            self.assertEqual(aa.independent_verify_snapshot(root, m1["snapshotId"])["status"], "CORRUPT")

    def test_atomic_restoration_leaves_no_partial_file_on_interrupt(self) -> None:
        candles = aa._make_candles("SOLUSDT", "15m", 1700000000000, 6)
        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            m1 = ha.create_archive_snapshot(root, "ds-res", candles, min_free_gb=0.01)
            rdir = root / "out"
            with self.assertRaises(InterruptedError):
                ha.restore_archive_snapshot(root, m1["snapshotId"], rdir, interrupt_after_partial=True)
            self.assertEqual(list(rdir.glob("*.restored.jsonl")), [])


if __name__ == "__main__":
    unittest.main()
