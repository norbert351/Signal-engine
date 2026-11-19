CREATE TABLE IF NOT EXISTS "research_hypotheses" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "hypothesis_id" varchar(64) NOT NULL UNIQUE,
  "candidate_name" varchar(180) NOT NULL,
  "strategy_key" varchar(64) NOT NULL,
  "research_family" varchar(64) NOT NULL,
  "source_references" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "source_page_refs" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "specification" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "implementation_version" varchar(32) NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "research_validation_runs" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "hypothesis_id" varchar(64) NOT NULL,
  "dataset_version" varchar(64) NOT NULL,
  "cost_model_version" varchar(32) NOT NULL,
  "overall_metrics" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "oos_metrics" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "walk_forward_results" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "cost_sensitivity" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "parameter_sensitivity" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "baseline_comparisons" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "failure_reasons" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "research_val_hypothesis_idx" ON "research_validation_runs" ("hypothesis_id", "created_at" DESC);

CREATE TABLE IF NOT EXISTS "agent_evaluation_runs" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "dataset_version" varchar(64) NOT NULL,
  "top_k" integer NOT NULL,
  "total_cases" integer NOT NULL,
  "passed_cases" integer NOT NULL,
  "failed_cases" integer NOT NULL,
  "metrics" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "case_results" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "agent_eval_created_idx" ON "agent_evaluation_runs" ("created_at" DESC);

CREATE TABLE IF NOT EXISTS "research_promotion_decisions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "candidate_id" varchar(64) NOT NULL,
  "strategy_key" varchar(64) NOT NULL,
  "promotion_state" varchar(32) NOT NULL,
  "decision" varchar(32) NOT NULL,
  "composite_score" numeric(8, 2) NOT NULL,
  "dataset_version" varchar(64) NOT NULL,
  "cost_model_version" varchar(32) NOT NULL,
  "candidate_version" varchar(32) NOT NULL,
  "thresholds" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "checks" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "failed_checks" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "missing_evidence" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "dimensions" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "explanation" text NOT NULL,
  "reviewer_status" varchar(32) DEFAULT 'automated_gate_only' NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "research_promo_candidate_idx" ON "research_promotion_decisions" ("candidate_id", "created_at" DESC);
