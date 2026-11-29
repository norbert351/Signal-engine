from __future__ import annotations

import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
import run_nextgen_backtests as rb


class NextGenBacktestEngineTests(unittest.TestCase):
    def test_simulate_trade_ambiguous_bar_resolves_conservatively_to_sl(self):
        bars = [
            rb.Bar(0, 100.0, 101.0, 99.0, 100.0, 10.0),
            rb.Bar(3_600_000, 100.0, 110.0, 90.0, 100.0, 10.0),  # touches both SL and TP
        ]
        trade, exit_idx = rb.simulate_trade(
            bars, 0, "BTCUSDT", "1h", "LONG", sl_price=98.0, rr_target=2.0,
            max_hold_bars=10, min_stop_pct=0.01, split="TRAIN", btc_regime="RANGE",
        )
        self.assertIsNotNone(trade)
        self.assertEqual(trade.exit_reason, "AMBIGUOUS_SL")
        self.assertEqual(trade.gross_r, -1.0)
        self.assertEqual(exit_idx, 1)

    def test_net_r_deducts_round_trip_cost_and_8h_funding(self):
        t = rb.Trade(
            "BTCUSDT", "4h", "LONG", 0, 4 * 3_600_000,
            100.0, 98.0, 104.0, 0.02, 2.0, 2, "TP", "OOS", "TREND_UP",
        )
        # 2 bars on 4h = 8h => 20bps + 1bps funding = 21bps = 0.0021; 0.0021 / 0.02 = 0.105R
        self.assertAlmostEqual(rb.net_r_for_cost(t, 20.0, 1.0), 2.0 - 0.105, places=6)

    def test_portfolio_caps_enforce_max_open_and_same_direction(self):
        trades = [
            rb.Trade(f"SYM{i}USDT", "1h", "LONG", 1000, 5000, 10.0, 9.8, 10.4, 0.02, 1.0, 1, "TP", "OOS", "TREND_UP")
            for i in range(4)
        ] + [
            rb.Trade(f"SHRT{i}USDT", "1h", "SHORT", 1000, 5000, 10.0, 10.2, 9.6, 0.02, 1.0, 1, "TP", "OOS", "TREND_UP")
            for i in range(4)
        ]
        capped = rb.apply_portfolio_caps(trades, max_open=5, max_same_dir=2)
        self.assertEqual(len(capped), 4)  # 2 LONG + 2 SHORT
        self.assertEqual(sum(1 for t in capped if t.direction == "LONG"), 2)
        self.assertEqual(sum(1 for t in capped if t.direction == "SHORT"), 2)


if __name__ == "__main__":
    unittest.main()
