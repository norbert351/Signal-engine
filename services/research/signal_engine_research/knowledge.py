from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any

_HERE = Path(__file__).resolve()
_REPO_ROOT = _HERE.parents[3] if len(_HERE.parents) > 3 else _HERE.parents[-1]
DEFAULT_PACK_PATH = _REPO_ROOT / "research" / "source-materials" / "knowledge-pack.json"


def _tokenize(text: str) -> set[str]:
    return {t for t in re.findall(r"[a-z0-9%/_+-]{2,}", text.lower())}


def search_trading_knowledge(
    query: str,
    source_id: str | None = None,
    top_k: int = 5,
    min_score: float = 0.15,
    pack_path: Path | None = None,
) -> dict[str, Any]:
    path = pack_path or DEFAULT_PACK_PATH
    if not path.exists():
        return {
            "status": "RAG_UNAVAILABLE",
            "fallbackUsed": True,
            "query": query,
            "citations": [],
            "conflicts": [],
        }

    pack = json.loads(path.read_text(encoding="utf-8"))
    q_tokens = _tokenize(query)
    if not q_tokens:
        return {
            "status": "NOT_FOUND_IN_SOURCE",
            "fallbackUsed": False,
            "query": query,
            "citations": [],
            "conflicts": [],
        }

    scored = []
    for chunk in pack.get("chunks", []):
        if source_id and chunk.get("sourceId") != source_id:
            continue
        hay = f"{chunk.get('sectionTitle', '')} {' '.join(chunk.get('topicTags', []))} {chunk.get('content', '')}"
        c_tokens = _tokenize(hay)
        overlap = len(q_tokens & c_tokens) / len(q_tokens)
        phrase_boost = 0.25 if query.strip().lower() in hay.lower() else 0.0
        score = round(min(1.0, overlap * 0.75 + phrase_boost), 4)
        if score >= min_score:
            scored.append((score, chunk))

    scored.sort(key=lambda item: item[0], reverse=True)
    top = scored[: max(1, min(top_k, 20))]
    if not top:
        return {
            "status": "NOT_FOUND_IN_SOURCE",
            "fallbackUsed": False,
            "query": query,
            "citations": [],
            "conflicts": [],
        }

    citations = [
        {
            "chunkKey": c["chunkKey"],
            "sourceId": c["sourceId"],
            "sectionTitle": c["sectionTitle"],
            "pdfPageIndex1": c["pdfPageIndex1"],
            "epistemicStatus": c["epistemicStatus"],
            "score": s,
            "excerpt": c["content"][:280].replace("\n", " "),
        }
        for s, c in top
    ]
    cited_sources = {c["sourceId"] for c in citations}
    conflicts = [
        cf
        for cf in pack.get("conflicts", [])
        if (cf["sourceAId"] in cited_sources or cf["sourceBId"] in cited_sources)
        and bool(q_tokens & _tokenize(f"{cf['topic']} {cf['sourceAPosition']} {cf['sourceBPosition']}"))
    ]
    return {
        "status": "GROUNDED",
        "fallbackUsed": False,
        "query": query,
        "citations": citations,
        "conflicts": conflicts,
    }
