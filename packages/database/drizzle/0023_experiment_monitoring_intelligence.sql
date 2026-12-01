CREATE TABLE IF NOT EXISTS research_monitoring_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  run_key varchar(128) NOT NULL UNIQUE,
  monitoring_version varchar(32) NOT NULL,
  trigger_source varchar(48) NOT NULL,
  overall_status varchar(48) NOT NULL,
  experiments_checked integer NOT NULL DEFAULT 0,
  healthy_count integer NOT NULL DEFAULT 0,
  review_required_count integer NOT NULL DEFAULT 0,
  summary jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS rmr_created_idx
  ON research_monitoring_runs (created_at);

CREATE TABLE IF NOT EXISTS research_experiment_assessments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id uuid NOT NULL REFERENCES research_monitoring_runs(id),
  experiment_id varchar(96) NOT NULL,
  registration_id varchar(96),
  expected_config_hash varchar(64) NOT NULL,
  observed_config_hash varchar(64),
  experiment_state varchar(32) NOT NULL,
  operational_status varchar(48) NOT NULL,
  evidence_quality_status varchar(48) NOT NULL,
  unique_observation_days integer NOT NULL DEFAULT 0,
  snapshot_count integer NOT NULL DEFAULT 0,
  accepted_signals integer NOT NULL DEFAULT 0,
  rejected_signals integer NOT NULL DEFAULT 0,
  resolved_outcomes integer NOT NULL DEFAULT 0,
  unresolved_outcomes integer NOT NULL DEFAULT 0,
  dimensions jsonb NOT NULL DEFAULT '{}'::jsonb,
  findings jsonb NOT NULL DEFAULT '[]'::jsonb,
  warning_codes jsonb NOT NULL DEFAULT '[]'::jsonb,
  assessed_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS rea_run_exp_uq
  ON research_experiment_assessments (run_id, experiment_id);
CREATE INDEX IF NOT EXISTS rea_exp_assessed_idx
  ON research_experiment_assessments (experiment_id, assessed_at);

CREATE TABLE IF NOT EXISTS research_monitoring_daily_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  report_date_utc varchar(10) NOT NULL UNIQUE,
  monitoring_version varchar(32) NOT NULL,
  overall_status varchar(48) NOT NULL,
  report_text text NOT NULL,
  report_payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS rmdr_created_idx
  ON research_monitoring_daily_reports (created_at);
