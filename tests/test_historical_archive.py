import tempfile
import unittest
from pathlib import Path

from scripts.historical_archive import (
    archive_health_report,
    create_archive_snapshot,
    rebuild_archive_index,
    restore_archive_snapshot,
    safe_resolve_under,
    verify_archive_snapshot,
)


def sample_candles():
    t0 = 1767225600000
    h = 3_600_000
    return [
        {
            "symbol": "BTCUSDT",
            "timeframe": "1h",
            "openTimestamp": t0,
            "closeTimestamp": t0 + h - 1,
            "openDecimal": "100.000000000000",
            "highDecimal": "102.000000000000",
            "lowDecimal": "99.000000000000",
            "closeDecimal": "101.000000000000",
            "volumeDecimal": "1000.000000000000",
            "isComplete": True,
        },
        {
            "symbol": "ETHUSDT",
            "timeframe": "1h",
            "openTimestamp": t0,
            "closeTimestamp": t0 + h - 1,
            "openDecimal": "50.000000000000",
            "highDecimal": "51.000000000000",
            "lowDecimal": "49.000000000000",
            "closeDecimal": "50.500000000000",
            "volumeDecimal": "500.000000000000",
            "isComplete": True,
        },
    ]


class TestHistoricalArchive(unittest.TestCase):
    def test_create_verify_restore_dedup_corruption_and_missing(self):
        with tempfile.TemporaryDirectory() as td:
            root = Path(td) / "archive"
            candles = sample_candles()
            m1 = create_archive_snapshot(root, "ds-1", candles, min_free_gb=0.01)
            sid = m1["snapshotId"]
            self.assertEqual(m1["totalCandleCount"], 2)

            v1 = verify_archive_snapshot(root, sid)
            self.assertEqual(v1["status"], "VERIFIED")

            restore_dir = Path(td) / "restored"
            r1 = restore_archive_snapshot(root, sid, restore_dir)
            self.assertEqual(r1["status"], "RESTORED_AND_VERIFIED")
            self.assertEqual(r1["restoredRowCount"], 2)
            self.assertEqual(r1["canonicalContentChecksum"], m1["canonicalContentChecksum"])

            # Deduplication on identical content with different dataset label
            m2 = create_archive_snapshot(root, "ds-2", candles, min_free_gb=0.01)
            self.assertTrue(m2["archiveObjects"][0]["deduplicated"])
            health = archive_health_report(root)
            self.assertEqual(health["totalArchiveObjects"], 1)
            self.assertEqual(health["orphanedCount"], 0)

            # Interrupted snapshot must NOT publish a manifest
            with self.assertRaises(InterruptedError):
                create_archive_snapshot(root, "ds-int", candles, min_free_gb=0.01, interrupt_after_staging=True)
            self.assertEqual(rebuild_archive_index(root)["snapshotCount"], 2)

            # Path traversal blocked
            with self.assertRaises(ValueError):
                safe_resolve_under(root, "../outside.json")

            # Corrupt object -> CORRUPT
            obj_path = root / m1["archiveObjects"][0]["objectPath"]
            obj_path.chmod(0o644)
            data = bytearray(obj_path.read_bytes())
            data[-1] ^= 0xFF
            obj_path.write_bytes(bytes(data))
            self.assertEqual(verify_archive_snapshot(root, sid)["status"], "CORRUPT")

            # Missing object -> MISSING_OBJECT
            obj_path.unlink()
            self.assertEqual(verify_archive_snapshot(root, sid)["status"], "MISSING_OBJECT")


if __name__ == "__main__":
    unittest.main()
