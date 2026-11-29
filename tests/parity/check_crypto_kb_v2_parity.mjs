import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { CRYPTO_KB_V2_SPECS, evaluateCryptoKbV2Strategy } from "../../packages/core/dist/index.js";

function makeWaveCandles(count, startMs, stepMs, seedOffset) {
  const out = [];
  let price = 100 + seedOffset;
  for (let i = 0; i < count; i++) {
    const wave = Math.sin((i + seedOffset) * 0.45) * 2.4 + Math.cos((i + seedOffset) * 0.17) * 1.6;
    const drift = seedOffset % 2 === 0 ? 0.25 : -0.20;
    const open = price;
    const close = Math.max(10, open + drift + wave * 0.35);
    const high = Math.max(open, close) + Math.abs(Math.sin(i * 1.3 + seedOffset)) * 1.2 + 0.2;
    const low = Math.max(1, Math.min(open, close) - Math.abs(Math.cos(i * 1.1 + seedOffset)) * 1.2 - 0.2);
    out.push({
      openTime: startMs + i * stepMs,
      closeTime: startMs + (i + 1) * stepMs - 1,
      open: Math.round(open * 1e6) / 1e6,
      high: Math.round(high * 1e6) / 1e6,
      low: Math.round(low * 1e6) / 1e6,
      close: Math.round(close * 1e6) / 1e6,
      volume: 1000,
      complete: true
    });
    price = close;
  }
  return out;
}

const fixtures = [];
for (const spec of CRYPTO_KB_V2_SPECS) {
  for (let seed = 0; seed < 4; seed++) {
    fixtures.push({
      strategyId: spec.strategyId,
      entry: makeWaveCandles(110, 1_700_000_000_000, 3_600_000, seed),
      htf: makeWaveCandles(75, 1_700_000_000_000 - 40 * 14_400_000, 14_400_000, seed)
    });
  }
}

const tsResults = fixtures.map((f) => {
  const sig = evaluateCryptoKbV2Strategy(f.strategyId, f.entry, f.htf);
  return sig ? { strategyId: f.strategyId, direction: sig.direction, entry: sig.entry, stopLoss: sig.stopLoss, targets: sig.targets } : null;
});

const pyScript = `
import json, sys
from signal_engine_research.crypto_kb_v2 import evaluate_crypto_kb_v2_strategy, load_crypto_kb_v2_specs
specs = load_crypto_kb_v2_specs()
fixtures = json.loads(sys.stdin.read())
out = []
for f in fixtures:
    sig = evaluate_crypto_kb_v2_strategy(f["strategyId"], f["entry"], f["htf"], specs=specs)
    out.append(None if sig is None else {"strategyId": f["strategyId"], "direction": sig["direction"], "entry": sig["entry"], "stopLoss": sig["stopLoss"], "targets": sig["targets"]})
print(json.dumps(out))
`;

const pyResults = JSON.parse(
  execFileSync("services/research/.venv/bin/python", ["-c", pyScript], {
    input: JSON.stringify(fixtures),
    encoding: "utf-8",
    env: { ...process.env, PYTHONPATH: "services/research" }
  })
);

assert.deepEqual(tsResults, pyResults);
console.log(`CRYPTO_KB_V2_PARITY_OK fixtures=${fixtures.length} strategies=${CRYPTO_KB_V2_SPECS.length}`);
