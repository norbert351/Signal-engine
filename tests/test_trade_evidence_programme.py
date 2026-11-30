import unittest

import scripts.run_nextgen_backtests as rb
from scripts.run_trade_evidence_programme import (
    cluster_and_bootstrap,
    replay_chronological,
    trade_to_canonical,
)


def make_rb_trade(sym: str, entry_ms: int, exit_ms: int, gross_r: float, direction: str = "LONG") -> rb.Trade:
    return rb.Trade(
        symbol=sym,
        timeframe="4h",
        direction=direction,
        entry_ms=entry_ms,
        exit_ms=exit_ms,
        entry_price=100.0,
        sl_price=98.0 if direction == "LONG" else 102.0,
        tp_price=105.0 if direction == "LONG" else 95.0,
        stop_pct=0.02,
        gross_r=gross_r,
        hold_bars=max(1, (exit_ms - entry_ms) // (4 * 3_600_000)),
        exit_reason="TP" if gross_r > 0 else "SL",
        split="OOS",
        btc_regime="TREND_UP",
    )


class TestTradeEvidenceProgramme(unittest.TestCase):
    def test_canonical_conversion_and_chronological_overlap_caps(self):
        base = 1_700_000_000_000
        raw = [
            make_rb_trade("BTCUSDT", base, base + 12 * 3_600_000, 1.5),
            make_rb_trade("ETHUSDT", base + 1_000, base + 8 * 3_600_000, -1.0),
            # 3rd simultaneous LONG excluded by max_same_dir=2
            make_rb_trade("SOLUSDT", base + 2_000, base + 6 * 3_600_000, 2.0),
            make_rb_trade("BTCUSDT", base + 24 * 3_600_000, base + 32 * 3_600_000, 0.8),
        ]
        recs = [trade_to_canonical(i, "TEST-1", "1.0.0", "hash123", t, "UNIT") for i, t in enumerate(raw)]
        summary, admitted = replay_chronological(recs, max_open=5, max_same_dir=2)
        self.assertTrue(summary["hypotheticalOnly"])
        self.assertFalse(summary["actualAccountExposureKnown"])
        self.assertEqual(summary["acceptedTradeCount"], 3)
        self.assertEqual(summary["excludedTradeCount"], 1)
        self.assertEqual([a["symbol"] for a in admitted], ["ETHUSDT", "BTCUSDT", "BTCUSDT"])

    def test_cluster_bootstrap_deterministic_and_guards_small_clusters(self):
        base = 1_700_000_000_000
        # 2 clusters only -> INSUFFICIENT
        small = [
            trade_to_canonical(i, "T", "1.0.0", "h", make_rb_trade("BTCUSDT", base + (i % 2) * 86_400_000, base + (i % 2) * 86_400_000 + 3_600_000, 1.0), "UNIT")
            for i in range(10)
        ]
        s_small = cluster_and_bootstrap("T", small, method="TIME_WINDOW")
        self.assertEqual(s_small["evidenceStatus"], "INSUFFICIENT")
        self.assertIsNone(s_small["lowerBound"])

        # 20 distinct clusters -> reproducible CI
        many = [
            trade_to_canonical(i, "T", "1.0.0", "h", make_rb_trade("BTCUSDT", base + i * 24 * 3_600_000, base + i * 24 * 3_600_000 + 4 * 3_600_000, 1.2 if i % 2 == 0 else -0.5), "UNIT")
            for i in range(20)
        ]
        a = cluster_and_bootstrap("T", many, method="TIME_WINDOW")
        b = cluster_and_bootstrap("T", many, method="TIME_WINDOW")
        self.assertEqual(a, b)
        self.assertEqual(a["clusterCount"], 20)
        self.assertIsNotNone(a["lowerBound"])


if __name__ == "__main__":
    unittest.main()
