import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

import audit_excursion_1m as ae


class ExcursionBoundaryAndCausalityTests(unittest.TestCase):
    def _base_trade(self, direction: str = "LONG", exit_reason: str = "TP") -> dict:
        return {
            "tradeId": "t-test-1",
            "strategyId": "NX-TEST",
            "symbol": "BTCUSDT",
            "timeframe": "1h",
            "direction": direction,
            "entryMs": 1700000000000,
            "exitMs": 1700003600000,
            "entryPrice": 100.0,
            "initialStopPrice": 98.0 if direction == "LONG" else 102.0,
            "targetPrice": 104.0 if direction == "LONG" else 96.0,
            "exitReason": exit_reason,
        }

    def test_pre_entry_and_post_exit_candles_excluded(self) -> None:
        tr = self._base_trade("LONG", "TP")
        p_exit = {"openMs": 1700003600000, "high": 105.0, "low": 99.0}
        bars = [
            {"openMs": 1699999940000, "open": 100, "high": 120, "low": 80, "close": 100, "complete": True},  # pre-entry
            {"openMs": 1700000000000, "open": 100, "high": 101, "low": 99.5, "close": 100.5, "complete": True},
            {"openMs": 1700003600000, "open": 100.5, "high": 104.5, "low": 99.8, "close": 104.0, "complete": True},
            {"openMs": 1700007200000, "open": 104, "high": 150, "low": 50, "close": 104, "complete": True},  # post-exit
        ]
        res = ae.independent_reconstruct_1m(tr, bars, p_exit)
        self.assertEqual(res["status"], "EXACT")
        self.assertEqual(res["mfeBoundsR"], [2.0, 2.0])
        self.assertEqual(res["maeBoundsR"], [0.25, 0.25])

    def test_resolving_bar_opposite_wick_triggers_bounded_mae(self) -> None:
        tr = self._base_trade("LONG", "TP")
        p_exit = {"openMs": 1700003600000, "high": 105.0, "low": 98.5}
        bars = [
            {"openMs": 1700000000000, "open": 100, "high": 101, "low": 99.5, "close": 100.5, "complete": True},
            # Resolving bar hits TP (104.5 >= 104) AND drops below pre_lo (98.5 < 99.5) without hitting SL (98.0)
            {"openMs": 1700003600000, "open": 100.5, "high": 104.5, "low": 98.5, "close": 104.0, "complete": True},
        ]
        res = ae.independent_reconstruct_1m(tr, bars, p_exit)
        self.assertEqual(res["status"], "BOUNDED")
        self.assertTrue(res["mfeExact"])
        self.assertFalse(res["maeExact"])
        self.assertEqual(res["maeBoundsR"], [0.25, 0.75])

    def test_same_1m_bar_sl_and_tp_is_ambiguous(self) -> None:
        tr = self._base_trade("LONG", "SL")
        p_exit = {"openMs": 1700003600000, "high": 105.0, "low": 97.5}
        bars = [
            {"openMs": 1700003600000, "open": 100, "high": 104.5, "low": 97.5, "close": 98.0, "complete": True},
        ]
        res = ae.independent_reconstruct_1m(tr, bars, p_exit)
        self.assertEqual(res["status"], "AMBIGUOUS")

    def test_parent_ohlc_mismatch_rejected(self) -> None:
        tr = self._base_trade("LONG", "TP")
        p_exit = {"openMs": 1700003600000, "high": 104.0, "low": 99.0}
        bars = [
            {"openMs": 1700003600000, "open": 100, "high": 108.0, "low": 99.5, "close": 104.0, "complete": True},
        ]
        res = ae.independent_reconstruct_1m(tr, bars, p_exit)
        self.assertEqual(res["status"], "PARENT_MISMATCH")
        self.assertFalse(res["parentConsistent"])


if __name__ == "__main__":
    unittest.main()
