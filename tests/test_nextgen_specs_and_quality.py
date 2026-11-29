from __future__ import annotations

import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

import freeze_nextgen_specs as fs
import verify_nextgen_data_quality as dq


class NextGenSpecsAndQualityTests(unittest.TestCase):
    def test_frozen_bundle_matches_deterministic_hashes_and_guards(self):
        spec_path = ROOT / "research" / "crypto_next_generation" / "strategy_specs.json"
        bundle = json.loads(spec_path.read_text())

        self.assertFalse(bundle["tradingExecution"])
        self.assertFalse(bundle["backtestExecuted"])
        self.assertEqual(bundle["totalVariants"], 12)
        self.assertEqual(bundle["trackCounts"]["TRACK_A_INTRADAY"], 6)
        self.assertEqual(bundle["trackCounts"]["TRACK_B_SWING"], 6)

        strategies = bundle["strategies"]
        fs.validate_specs(strategies)
        for s in strategies:
            expected_hash = fs.compute_config_hash(s)
            self.assertEqual(s["configHash"], expected_hash)
            self.assertEqual(len(expected_hash), 16)
            self.assertFalse(s["enabled"])
            self.assertFalse(s["approved"])
            self.assertFalse(s["tradingExecution"])
            self.assertEqual(s["status"], "PRE_REGISTERED")

    def test_expected_bars_gap_calculation(self):
        # 24h on 1h = 25 inclusive bars (00:00 .. 24:00)
        self.assertEqual(dq.compute_expected_bars(0, 86400, 3600), 25)
        self.assertEqual(dq.compute_expected_bars(100, 50, 3600), 0)
        self.assertEqual(dq.compute_expected_bars(0, 86400, 0), 0)


if __name__ == "__main__":
    unittest.main()
