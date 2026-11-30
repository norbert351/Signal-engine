# Dependency Register — Next-Generation Intelligence Programme

**Audit Date (UTC):** 2026-11-30  
**New Dependencies Added:** **0** (all new capabilities implemented in existing TypeScript `@signal-engine/core` and Python stdlib).

| Dependency | Location | Version / Constraint | License | Purpose |
| :--- | :--- | :--- | :--- | :--- |
| `typescript` | `packages/core/package.json` | `^5.9.0` | Apache-2.0 | Authoritative deterministic engines |
| `vitest` | `packages/core/package.json` | `^3.2.0` | MIT | Unit & regression testing |
| `drizzle-orm` | `packages/database/package.json` | `>=0.45.2` | Apache-2.0 | PostgreSQL persistence |
| `postgres` | `packages/database/package.json` | `^3.4.9` | Unlicense | Staging/test DB driver |
| `fastapi` / `uvicorn` / `pydantic` | `services/research/requirements.txt` | `>=0.115,<1` / `>=0.30,<1` / `>=2.9,<3` | MIT | Existing isolated research service |
| `pandas` / `numpy` | `services/research/requirements.txt` | `>=2.2,<3` / `>=2.1,<3` | BSD-3-Clause | Existing research service only |
