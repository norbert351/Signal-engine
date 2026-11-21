# 11 — DeepSeek AI Research Integration

**Implementation:** [deepseek-research.ts](file:///home/deploy/Signal-engine/packages/core/src/deepseek-research.ts) (`MARKET_RESEARCH_PROMPT_VERSION = "mkt-intel-ai-v1"`)  
**Verification Tests:** [deepseek-research.spec.ts](file:///home/deploy/Signal-engine/packages/core/src/deepseek-research.spec.ts)

---

## 1. Environment & Safety Verification
- `DEEPSEEK_API_KEY` is **unset** in `.env` (`DEEPSEEK_API_KEY=UNSET`), so live external DeepSeek API calls were **not** executed and `$0` API credits were consumed.
- No secrets were printed; `.env.staging` was untouched.
- Deterministic fallback behavior (`providerKey: "deterministic_fallback"`) is verified by `deepseek-research.spec.ts` (`3/3` tests passing), covering schema validation, malformed/missing key fallback, and strict read-only advisory boundaries (`AI` cannot generate entry/SL/TP prices, approve strategies, or override deterministic risk controls).
