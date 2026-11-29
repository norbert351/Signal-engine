import json
import subprocess
from pathlib import Path

from signal_engine_research.crypto_kb_strategies import load_crypto_kb_specs

ROOT = Path(__file__).resolve().parents[3]


def test_pre_registered_specs_count_and_hashes():
    specs = load_crypto_kb_specs()
    assert len(specs) == 12
    hashes = {s["specHash"] for s in specs.values()}
    assert len(hashes) == 12


def test_ts_python_crypto_kb_parity():
    res = subprocess.run(
        ["node", str(ROOT / "tests" / "parity" / "check_crypto_kb_parity.mjs")],
        cwd=str(ROOT),
        capture_output=True,
        text=True,
        check=True,
    )
    assert "CRYPTO_KB_PARITY_OK" in res.stdout
