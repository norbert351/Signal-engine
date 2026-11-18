-- 0012_trading_knowledge_base.sql
-- Normalized, searchable, visually grounded Trading Knowledge Base tables

CREATE TABLE IF NOT EXISTS "trading_knowledge_sources" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "source_id" varchar(64) NOT NULL UNIQUE,
  "title" text NOT NULL,
  "author" varchar(128) NOT NULL DEFAULT 'Unspecified',
  "filename" text NOT NULL,
  "file_type" varchar(16) NOT NULL,
  "sha256" varchar(64) NOT NULL,
  "size_bytes" integer NOT NULL,
  "page_count" integer,
  "market_context" varchar(32) NOT NULL DEFAULT 'multi_asset',
  "summary" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS "trading_knowledge_sources_source_id_idx" ON "trading_knowledge_sources" ("source_id");

CREATE TABLE IF NOT EXISTS "trading_knowledge_chunks" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "chunk_key" varchar(128) NOT NULL UNIQUE,
  "source_id" varchar(64) NOT NULL REFERENCES "trading_knowledge_sources"("source_id"),
  "section_title" text NOT NULL,
  "topic_tags" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "market_applicability" varchar(32) NOT NULL DEFAULT 'multi_asset',
  "timeframes" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "epistemic_status" varchar(24) NOT NULL DEFAULT 'rule',
  "pdf_page_index_1" integer,
  "pdf_page_index_0" integer,
  "printed_page" varchar(32),
  "visual_asset_refs" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "content" text NOT NULL,
  "token_count" integer NOT NULL DEFAULT 0,
  "embedding_vector" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "metadata" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS "trading_knowledge_chunks_key_idx" ON "trading_knowledge_chunks" ("chunk_key");
CREATE INDEX IF NOT EXISTS "trading_knowledge_chunks_source_page_idx" ON "trading_knowledge_chunks" ("source_id", "pdf_page_index_1");
CREATE INDEX IF NOT EXISTS "trading_knowledge_chunks_epistemic_idx" ON "trading_knowledge_chunks" ("epistemic_status", "market_applicability");
CREATE INDEX IF NOT EXISTS "trading_knowledge_chunks_fts_idx" ON "trading_knowledge_chunks" USING GIN (to_tsvector('english', coalesce("section_title", '') || ' ' || coalesce("content", '')));

CREATE TABLE IF NOT EXISTS "trading_knowledge_rules" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "rule_id" varchar(96) NOT NULL UNIQUE,
  "source_id" varchar(64) NOT NULL REFERENCES "trading_knowledge_sources"("source_id"),
  "setup_name" text NOT NULL,
  "category" varchar(48) NOT NULL,
  "direction" varchar(16) NOT NULL DEFAULT 'BOTH',
  "conditions" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "trigger" text NOT NULL,
  "entry_logic" text NOT NULL,
  "stop_loss_logic" text NOT NULL,
  "target_logic" text NOT NULL,
  "no_trade_conditions" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "unspecified_fields" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "epistemic_status" varchar(24) NOT NULL DEFAULT 'rule',
  "source_page_refs" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "visual_asset_refs" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "market_applicability" varchar(32) NOT NULL DEFAULT 'multi_asset',
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS "trading_knowledge_rules_rule_id_idx" ON "trading_knowledge_rules" ("rule_id");
CREATE INDEX IF NOT EXISTS "trading_knowledge_rules_source_cat_idx" ON "trading_knowledge_rules" ("source_id", "category");

CREATE TABLE IF NOT EXISTS "trading_knowledge_visual_assets" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "asset_id" varchar(96) NOT NULL UNIQUE,
  "source_id" varchar(64) NOT NULL REFERENCES "trading_knowledge_sources"("source_id"),
  "pdf_page_index_1" integer,
  "pdf_page_index_0" integer,
  "printed_page" varchar(32),
  "asset_type" varchar(32) NOT NULL,
  "relative_path" text NOT NULL,
  "width" integer,
  "height" integer,
  "sha256" varchar(64) NOT NULL,
  "caption" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS "trading_knowledge_visual_assets_id_idx" ON "trading_knowledge_visual_assets" ("asset_id");
CREATE INDEX IF NOT EXISTS "trading_knowledge_visual_assets_source_page_idx" ON "trading_knowledge_visual_assets" ("source_id", "pdf_page_index_1");

CREATE TABLE IF NOT EXISTS "trading_knowledge_conflicts" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "conflict_key" varchar(96) NOT NULL UNIQUE,
  "topic" text NOT NULL,
  "source_a_id" varchar(64) NOT NULL,
  "source_a_page_ref" varchar(64) NOT NULL,
  "source_a_position" text NOT NULL,
  "source_b_id" varchar(64) NOT NULL,
  "source_b_page_ref" varchar(64) NOT NULL,
  "source_b_position" text NOT NULL,
  "severity" varchar(16) NOT NULL DEFAULT 'moderate',
  "resolution_guidance" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS "trading_knowledge_conflicts_key_idx" ON "trading_knowledge_conflicts" ("conflict_key");
