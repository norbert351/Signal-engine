import unittest
from pathlib import Path

from scripts.run_nextgen_continuous_validation import (
    classify_strategy_degradation,
    generate_continuous_validation_report,
)

REPO_ROOT = Path(__file__).resolve().parent.parent


class TestNextGenContinuousValidation(unittest.TestCase):
    def test_degradation_classifier_respects_insufficient_and_critical_guards(self):
        insuff = classify_strategy_degradation(
            {"strategyId": "S-SMALL", "cappedTrades": 12, "oosTrades": 5}
        )
        self.assertEqual(insuff["severity"], "INSUFFICIENT")
        self.assertFalse(insuff["autoRetrainAllowed"])
        self.assertFalse(insuff["tradingExecution"])

        crit = classify_strategy_degradation(
            {
                "strategyId": "S-BAD",
                "cappedTrades": 150,
                "oosTrades": 40,
                "oosExp20bps": -0.22,
                "overallPf20bps": 0.78,
                "maxDrawdownPct20bps": 30.5,
            }
        )
        self.assertEqual(crit["severity"], "CRITICAL")
        self.assertEqual(crit["recommendedAction"], "KEEP_DISABLED")

    def test_report_generation_is_deterministic_and_non_executing(self):
        report = generate_continuous_validation_report(REPO_ROOT)
        self.assertFalse(report["tradingExecution"])
        self.assertFalse(report["autoRetrainAllowed"])
        self.assertFalse(report["autoPromotionAllowed"])
        self.assertEqual(report["totalStrategiesChecked"], 14)
        self.assertTrue(report["protectedBoundary"]["exp10NotStarted"])


if __name__ == "__main__":
    unittest.main()
