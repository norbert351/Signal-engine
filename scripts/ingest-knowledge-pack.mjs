import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { computeTextEmbedding } from "../packages/core/dist/index.js";
import { upsertKnowledgePack, sql } from "../packages/database/dist/index.js";

const RAW_PATH =
  process.argv[2] ??
  "/home/deploy/.gemini/antigravity-cli/brain/6b1e733a-7f75-4dc5-82c6-e74b83c200c4/scratch/pdf_audit/knowledge_pack_raw.json";
const OUT_PACK_PATH = fileURLToPath(new URL("../research/source-materials/knowledge-pack.json", import.meta.url));

const raw = JSON.parse(readFileSync(RAW_PATH, "utf8"));

const chunks = raw.chunks.map((c) => ({
  ...c,
  embeddingVector: computeTextEmbedding(`${c.sectionTitle} ${c.topicTags.join(" ")} ${c.content}`)
}));

const visualAssets = raw.visualAssets.map((a) => ({
  assetId: a.asset_id,
  sourceId: a.source_id,
  pdfPageIndex1: a.pdf_page_index_1,
  pdfPageIndex0: a.pdf_page_index_0,
  printedPage: a.printed_page,
  assetType: a.asset_type,
  relativePath: a.relative_path,
  width: a.width,
  height: a.height,
  sha256: a.sha256,
  caption: null
}));

const pack = {
  schemaVersion: "trading-knowledge-v1",
  generatedAt: raw.generatedAt,
  sources: raw.sources,
  chunks,
  rules: raw.rules,
  visualAssets,
  conflicts: raw.conflicts
};

writeFileSync(OUT_PACK_PATH, JSON.stringify(pack, null, 2), "utf8");
console.log(`Wrote ${OUT_PACK_PATH} (${chunks.length} chunks, ${visualAssets.length} visual assets)`);

if (process.env.DATABASE_URL) {
  const counts = await upsertKnowledgePack(pack);
  console.log("Upserted into staging DB:", counts);
  await sql.end({ timeout: 5 });
} else {
  console.log("DATABASE_URL not set; skipped DB upsert.");
}
