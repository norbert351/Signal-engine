import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

import audit_excursion_1m as ae
import run_historical_preservation_programme as rhp
import run_nextgen_backtests as rb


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


class BudgetEnforcementAuditTests(unittest.TestCase):
    def _write_trades(self, path: Path, trades: list[dict]) -> None:
        path.write_text("\n".join(json.dumps(t) for t in trades) + "\n", encoding="utf-8")

    def _make_bounded_trade(self, tid: str, tf: str, entry_ms: int, exit_ms: int) -> dict:
        return {
            "tradeId": tid,
            "strategyId": "NX-TEST",
            "symbol": "BTCUSDT",
            "timeframe": tf,
            "direction": "LONG",
            "entryMs": entry_ms,
            "exitMs": exit_ms,
            "entryPrice": 100.0,
            "initialStopPrice": 98.0,
            "targetPrice": 104.0,
            "exitReason": "TP",
            "mfeStatus": "BOUNDED",
            "maeStatus": "BOUNDED",
            "mfeLowerBoundR": 1.0,
            "mfeUpperBoundR": 2.5,
            "maeLowerBoundR": 0.1,
            "maeUpperBoundR": 0.1,
        }

    def test_cumulative_budget_and_timeframe_estimation_enforced(self) -> None:
        t0 = 1_700_000_000_000
        trades = [
            self._make_bounded_trade("t1", "15m", t0, t0),          # est = 15
            self._make_bounded_trade("t2", "1h", t0, t0),           # est = 60
            self._make_bounded_trade("t3", "4h", t0, t0),           # est = 240 -> over 100 ceiling
        ]
        with tempfile.TemporaryDirectory() as td:
            jp = Path(td) / "trades.jsonl"
            self._write_trades(jp, trades)
            with (
                patch.object(rhp, "_psql_query", return_value=[f"BTCUSDT|{t0 - 1000}|{t0 + 100_000_000}"]),
                patch.object(
                    rhp,
                    "load_1m_candles_for_window",
                    side_effect=lambda _s, a, _b: [
                        rb.Bar(a, 100.0, 104.5, 99.5, 104.0, 10.0)
                    ] * 15,
                ),
            ):
                r1 = rhp.run_selective_1m_reconstruction(jp, max_trades=500, max_1m_candles=100)
                r2 = rhp.run_selective_1m_reconstruction(jp, max_trades=500, max_1m_candles=100)

        self.assertEqual(r1["selectedFor1mResolution"], 2)  # t3 (240 est) excluded under 100 cap
        self.assertLessEqual(r1["oneMinCandlesExamined"], 100)
        self.assertEqual(r1["selectedFor1mResolution"], r2["selectedFor1mResolution"])
        self.assertEqual(r1["resolvedExactVia1m"], r2["resolvedExactVia1m"])

    def test_hard_post_query_cap_prevents_overrun_across_multiple_trades(self) -> None:
        t0 = 1_700_000_000_000
        trades = [
            self._make_bounded_trade("t1", "15m", t0, t0),
            self._make_bounded_trade("t2", "15m", t0, t0),
            self._make_bounded_trade("t3", "15m", t0, t0),
        ]
        with tempfile.TemporaryDirectory() as td:
            jp = Path(td) / "trades.jsonl"
            self._write_trades(jp, trades)
            with (
                patch.object(rhp, "_psql_query", return_value=[f"BTCUSDT|{t0 - 1000}|{t0 + 100_000_000}"]),
                patch.object(
                    rhp,
                    "load_1m_candles_for_window",
                    side_effect=lambda _s, a, _b: [rb.Bar(a, 100.0, 104.5, 99.5, 104.0, 10.0)] * 20,
                ),
            ):
                # 3 * 15 est = 45 <= 50, but actual loaded = 20 per trade -> 3rd trade (60 > 50) stopped!
                res = rhp.run_selective_1m_reconstruction(jp, max_trades=500, max_1m_candles=50)
        self.assertEqual(res["oneMinCandlesExamined"], 40)
        self.assertEqual(res["resolvedExactVia1m"], 2)
        self.assertEqual(res["remainingBoundedInBatch"], 1)


if __name__ == "__main__":
    unittest.main()
