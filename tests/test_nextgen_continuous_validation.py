import tempfile
import unittest
from pathlib import Path

from scripts.run_nextgen_continuous_validation import (
    MIN_OOS_SAMPLES,
    atomic_write_json,
    classify_strategy_degradation,
    generate_continuous_validation_report,
)

REPO_ROOT = Path(__file__).resolve().parent.parent


class TestNextGenContinuousValidation(unittest.TestCase):
    def test_degradation_classifier_enforces_30_oos_samples_and_no_proven_edge(self):
        insuff = classify_strategy_degradation(
            {
                "strategyId": "NX-SWING-4H-MS-BOS-V1",
                "cappedTrades": 91,
                "oosTrades": 22,
                "oosExp20bps": -0.1742,
                "oosPf20bps": 0.7661,
                "qualified": False,
            }
        )
        self.assertEqual(MIN_OOS_SAMPLES, 30)
        self.assertEqual(insuff["severity"], "INSUFFICIENT")
        self.assertEqual(insuff["edgeHistoryState"], "INSUFFICIENT_EVIDENCE")
        self.assertFalse(insuff["autoRetrainAllowed"])
        self.assertFalse(insuff["tradingExecution"])

        # Positive OOS should not be falsely marked CRITICAL due to train/val drawdown
        ob_mit = classify_strategy_degradation(
            {
                "strategyId": "NX-SWING-4H-OB-MITIGATION-V1",
                "cappedTrades": 372,
                "oosTrades": 84,
                "trainValExp20bps": -0.043,
                "oosExp20bps": 0.1417,
                "oosPf20bps": 1.2377,
                "overallPf20bps": 0.998,
                "maxDrawdownPct20bps": 30.39,
                "qualified": False,
            }
        )
        self.assertEqual(ob_mit["severity"], "WATCH")
        self.assertEqual(ob_mit["edgeHistoryState"], "NO_PROVEN_EDGE")
        self.assertEqual(ob_mit["recommendedAction"], "KEEP_DISABLED")

        crit = classify_strategy_degradation(
            {
                "strategyId": "S-BAD",
                "cappedTrades": 150,
                "oosTrades": 40,
                "oosExp20bps": -0.22,
                "oosPf20bps": 0.78,
                "maxDrawdownPct20bps": 30.5,
                "qualified": True,
            }
        )
        self.assertEqual(crit["severity"], "CRITICAL")
        self.assertEqual(crit["edgeHistoryState"], "PROVEN_EDGE_DEGRADED")
        self.assertEqual(crit["recommendedAction"], "KEEP_DISABLED")

    def test_report_generation_is_deterministic_atomic_and_non_executing(self):
        r1 = generate_continuous_validation_report(REPO_ROOT)
        r2 = generate_continuous_validation_report(REPO_ROOT)
        for r in (r1, r2):
            r.pop("generatedAt", None)
            r["preflight"].pop("loadAvg", None)
            r["preflight"].pop("memAvailableMb", None)
        self.assertEqual(r1, r2)
        self.assertFalse(r1["tradingExecution"])
        self.assertFalse(r1["autoRetrainAllowed"])
        self.assertFalse(r1["autoPromotionAllowed"])
        self.assertEqual(r1["totalStrategiesChecked"], 14)
        self.assertEqual(r1["severityCounts"].get("INSUFFICIENT"), 4)
        self.assertTrue(r1["protectedBoundary"]["exp10NotStarted"])

        with tempfile.TemporaryDirectory() as td:
            out = Path(td) / "report.json"
            atomic_write_json(out, {"ok": True})
            self.assertTrue(out.exists())
            self.assertEqual(list(Path(td).iterdir()), [out])


if __name__ == "__main__":
    unittest.main()
