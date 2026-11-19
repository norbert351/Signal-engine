from pathlib import Path
from signal_engine_research.knowledge import search_trading_knowledge

PACK_PATH = Path(__file__).resolve().parents[3] / "research" / "source-materials" / "knowledge-pack.json"


def test_knowledge_search_grounded_and_conflicts():
    res = search_trading_knowledge(
        query="Pivot Points VWAP Stoch RSI overbought",
        pack_path=PACK_PATH,
    )
    assert res["status"] == "GROUNDED"
    assert len(res["citations"]) > 0
    assert any(c["sourceId"] in ("emperorbtc-manual", "emperorbtc-strategy-image") for c in res["citations"])
    assert any(cf["conflictKey"] == "CONFLICT-STOCH-RSI-OB-OS" for cf in res["conflicts"])


def test_knowledge_search_not_found_in_source():
    res = search_trading_knowledge(
        query="quantum entanglement lunar astrological cycle",
        min_score=0.2,
        pack_path=PACK_PATH,
    )
    assert res["status"] == "NOT_FOUND_IN_SOURCE"
    assert res["citations"] == []


def test_knowledge_search_unavailable_fallback():
    res = search_trading_knowledge(
        query="VWAP",
        pack_path=Path("/tmp/nonexistent-knowledge-pack.json"),
    )
    assert res["status"] == "RAG_UNAVAILABLE"
    assert res["fallbackUsed"] is True
