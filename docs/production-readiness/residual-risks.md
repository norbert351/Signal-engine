# Residual Risks Register

1. **Zero Qualified Crypto Strategies (`0/12`):** None of the 12 pre-registered knowledge-base strategies achieved positive `train+validation` cost-adjusted expectancy. Production should **not** enable any automated signal emission until a strategy passes `EXPERIMENTAL` and `QUALIFIED` gates.
2. **Host 4-vCPU Contention (`CPU PSI avg60` ~45–70%):** Sharing 4 vCPUs across ~36 containers (production + staging + Supabase + Alveron/n8n) leaves insufficient headroom for 6h/24h extended soak tests without host consolidation or moving staging/research to a dedicated host.
3. **High-Severity Transitive Dependency (`drizzle-orm <0.45.2`):** `pnpm audit --prod` reports `GHSA-gpj5-g38j-94v9` in `drizzle-orm` (SQL injection via improperly escaped SQL identifiers). Upgrade `drizzle-orm >=0.45.2` in a dedicated dependency PR.
4. **Telegram Credentials Unset in Staging:** `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID` are unset in `/home/deploy/Signal-engine-staging/.env.staging`; live Telegram delivery remains unverified until set.
