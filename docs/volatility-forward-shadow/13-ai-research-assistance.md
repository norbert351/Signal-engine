# 13 — DeepSeek AI Research Assistance

**Status:** `UNAVAILABLE_DETERMINISTIC_FALLBACK_ACTIVE` (`DEEPSEEK_API_KEY` is unset in `.env`).

---

## Audit & Safety Verification
- No secrets printed; `.env.staging` unmodified; `$0` AI API credits spent.
- Deterministic fallback in [deepseek-research.ts](file:///home/deploy/Signal-engine/packages/core/src/deepseek-research.ts) is verified by `deepseek-research.spec.ts` (`3/3` tests passing).
- AI remains strictly optional and read-only; it cannot generate entry/SL/TP levels, modify `EXP-08` parameters, override cluster risk controls, or approve strategies.
