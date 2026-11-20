from pathlib import Path
import pytest
from signal_engine_research.knowledge import search_trading_knowledge

_parents = Path(__file__).resolve().parents
_MONO_PACK = (_parents[3] / "research" / "source-materials" / "knowledge-pack.json") if len(_parents) > 3 else None
_LOCAL_PACK = Path(__file__).resolve().parent / "fixtures" / "knowledge-pack.json"
PACK_PATH = _MONO_PACK if (_MONO_PACK is not None and _MONO_PACK.exists()) else _LOCAL_PACK


def test_knowledge_search_grounded_and_conflicts():
    if PACK_PATH is None or not PACK_PATH.exists():
        pytest.skip("Monorepo root / research/source-materials not mounted in container")
    res = search_trading_knowledge(
        query="Pivot Points VWAP Stoch RSI overbought",
        pack_path=PACK_PATH,
    )
    assert res["status"] == "GROUNDED"
    assert len(res["citations"]) > 0
    assert any(c["sourceId"] in ("emperorbtc-manual", "emperorbtc-strategy-image") for c in res["citations"])
    assert any(cf["conflictKey"] == "CONFLICT-STOCH-RSI-OB-OS" for cf in res["conflicts"])


def test_knowledge_search_not_found_in_source():
    if PACK_PATH is None or not PACK_PATH.exists():
        pytest.skip("Monorepo root / research/source-materials not mounted in container")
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
