import unittest

import scripts.run_nextgen_backtests as rb
from scripts.evidence_reliability import (
    Pcg32,
    canonical_percentile,
    create_snapshot_manifest,
    run_canonical_cluster_bootstrap,
)


class TestEvidenceReliability(unittest.TestCase):
    def test_pcg32_reference_vectors_and_bootstrap_determinism(self):
        r = Pcg32(42, 1)
        vecs = [r.next_uint32() for _ in range(8)]
        self.assertEqual(
            vecs,
            [
                1307692281,
                3850602322,
                1491967504,
                4091771729,
                3882238836,
                1795024040,
                2266118430,
                1938801432,
            ],
        )
        self.assertEqual(canonical_percentile([0.0, 10.0, 20.0, 30.0], 0.25), 7.5)

        clusters = [[0.5, 1.0], [-0.5], [1.2], [0.1, 0.3], [-0.2], [0.8], [0.4, -0.1], [0.9], [-0.3], [0.6]]
        b = run_canonical_cluster_bootstrap(clusters, seed=42, seq=1, iterations=1000, confidence_level=0.95)
        self.assertEqual(b["prngAlgorithm"], "PCG32-XSH-RR")
        self.assertEqual(b["mean"], 0.363268)
        self.assertEqual(b["standardError"], 0.15011)
        self.assertEqual(b["lowerBound"], 0.074875)
        self.assertEqual(b["upperBound"], 0.654545)

    def test_snapshot_manifest_order_independence_and_content_sensitivity(self):
        b1 = rb.Bar(1767225600000, 100.0, 102.0, 99.0, 101.0, 1000.0)
        b2 = rb.Bar(1767229200000, 101.0, 103.0, 100.0, 102.0, 1100.0)
        m1 = create_snapshot_manifest("test", {("BTCUSDT", "1h"): [b1, b2]}, {"1h": 3_600_000}, "2026-12-01T00:00:00Z")
        m2 = create_snapshot_manifest("test", {("BTCUSDT", "1h"): [b2, b1]}, {"1h": 3_600_000}, "2026-12-01T00:00:00Z")
        self.assertEqual(m1["contentChecksum"], m2["contentChecksum"])
        self.assertEqual(m1["snapshotChecksum"], m2["snapshotChecksum"])

        b2_mod = rb.Bar(1767229200000, 101.0, 103.5, 100.0, 102.0, 1100.0)
        m3 = create_snapshot_manifest("test", {("BTCUSDT", "1h"): [b1, b2_mod]}, {"1h": 3_600_000}, "2026-12-01T00:00:00Z")
        self.assertNotEqual(m1["contentChecksum"], m3["contentChecksum"])


if __name__ == "__main__":
    unittest.main()
