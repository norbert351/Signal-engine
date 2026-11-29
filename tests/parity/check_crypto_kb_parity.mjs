import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { CRYPTO_KB_STRATEGY_SPECS, evaluateCryptoKbStrategy } from "../../packages/core/dist/index.js";

function makeWaveCandles(count, startMs, stepMs, seedOffset) {
  const out = [];
  let price = 100 + seedOffset;
  for (let i = 0; i < count; i++) {
    const wave = Math.sin((i + seedOffset) * 0.45) * 2.4 + Math.cos((i + seedOffset) * 0.17) * 1.6;
    const drift = (seedOffset % 2 === 0 ? 0.12 : -0.08);
    const open = price;
    const close = Math.max(10, open + drift + wave * 0.35);
    const wickUp = Math.abs(Math.sin(i * 1.3 + seedOffset)) * 1.2 + 0.2;
    const wickDn = Math.abs(Math.cos(i * 1.1 + seedOffset)) * 1.2 + 0.2;
    const high = Math.max(open, close) + wickUp;
    const low = Math.max(1, Math.min(open, close) - wickDn);
    out.push({
      openTime: startMs + i * stepMs,
      closeTime: startMs + (i + 1) * stepMs - 1,
      open: Math.round(open * 1e6) / 1e6,
      high: Math.round(high * 1e6) / 1e6,
      low: Math.round(low * 1e6) / 1e6,
      close: Math.round(close * 1e6) / 1e6,
      volume: 1000 + (i % 17) * 125,
      complete: true
    });
    price = close;
  }
  return out;
}

const fixtures = [];
for (const spec of CRYPTO_KB_STRATEGY_SPECS) {
  const stepMs = spec.timeframe === "15m" ? 900_000 : spec.timeframe === "1h" ? 3_600_000 : 14_400_000;
  const htfStepMs = spec.htfTimeframe === "1h" ? 3_600_000 : spec.htfTimeframe === "4h" ? 14_400_000 : 86_400_000;
  for (let seed = 0; seed < 4; seed++) {
    const entry = makeWaveCandles(110, 1_700_000_000_000, stepMs, seed);
    const htf = spec.htfTimeframe ? makeWaveCandles(75, 1_700_000_000_000 - 40 * htfStepMs, htfStepMs, seed) : [];
    fixtures.push({ strategyId: spec.strategyId, entry, htf });
  }
}

const tsResults = fixtures.map((f) => {
  const sig = evaluateCryptoKbStrategy(f.strategyId, f.entry, f.htf);
  return sig
    ? {
        strategyId: f.strategyId,
        direction: sig.direction,
        entry: sig.entry,
        stopLoss: sig.stopLoss,
        targets: sig.targets
      }
    : null;
});

const pyScript = `
import json, sys
from signal_engine_research.crypto_kb_strategies import evaluate_crypto_kb_strategy, load_crypto_kb_specs
specs = load_crypto_kb_specs()
fixtures = json.loads(sys.stdin.read())
out = []
for f in fixtures:
    sig = evaluate_crypto_kb_strategy(f["strategyId"], f["entry"], f["htf"], specs=specs)
    if sig is None:
        out.append(None)
    else:
        out.append({
            "strategyId": f["strategyId"],
            "direction": sig["direction"],
            "entry": sig["entry"],
            "stopLoss": sig["stopLoss"],
            "targets": sig["targets"],
        })
print(json.dumps(out))
`;

const pyOut = execFileSync("services/research/.venv/bin/python", ["-c", pyScript], {
  input: JSON.stringify(fixtures),
  encoding: "utf-8",
  env: { ...process.env, PYTHONPATH: "services/research" }
});
const pyResults = JSON.parse(pyOut);

assert.equal(tsResults.length, pyResults.length);
for (let i = 0; i < tsResults.length; i++) {
  assert.deepEqual(tsResults[i], pyResults[i], `Parity mismatch at fixture ${i} (${fixtures[i].strategyId})`);
}

console.log(`CRYPTO_KB_PARITY_OK fixtures=${fixtures.length} strategies=${CRYPTO_KB_STRATEGY_SPECS.length}`);
