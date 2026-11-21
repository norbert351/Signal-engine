CREATE TABLE IF NOT EXISTS historical_dataset_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dataset_id varchar(64) NOT NULL UNIQUE,
  provider varchar(32) NOT NULL,
  sha256 varchar(64) NOT NULL,
  total_candles integer NOT NULL,
  symbols jsonb NOT NULL DEFAULT '[]'::jsonb,
  timeframes jsonb NOT NULL DEFAULT '[]'::jsonb,
  start_timestamp timestamptz NOT NULL,
  end_timestamp timestamptz NOT NULL,
  quality_report jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS robustness_experiments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  experiment_id varchar(96) NOT NULL UNIQUE,
  dataset_id varchar(64) NOT NULL,
  dataset_hash varchar(64) NOT NULL,
  config_hash varchar(64) NOT NULL,
  strategy_id varchar(64) NOT NULL,
  strategy_version varchar(32) NOT NULL,
  timeframe varchar(8) NOT NULL,
  cost_model_version varchar(48) NOT NULL,
  risk_model_version varchar(48) NOT NULL,
  status varchar(32) NOT NULL,
  qualification_state varchar(32) NOT NULL,
  metrics jsonb NOT NULL DEFAULT '{}'::jsonb,
  enabled boolean NOT NULL DEFAULT false,
  approved boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS robustness_experiment_folds (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  fold_key varchar(128) NOT NULL UNIQUE,
  experiment_id varchar(96) NOT NULL,
  fold_index integer NOT NULL,
  train_start timestamptz NOT NULL,
  train_end timestamptz NOT NULL,
  val_end timestamptz NOT NULL,
  test_end timestamptz NOT NULL,
  train_trades integer NOT NULL,
  val_trades integer NOT NULL,
  test_trades integer NOT NULL,
  purged_count integer NOT NULL DEFAULT 0,
  train_pf numeric(12, 4) NOT NULL,
  test_pf numeric(12, 4) NOT NULL,
  test_avg_net_r numeric(12, 4) NOT NULL,
  test_max_drawdown_pct numeric(10, 4) NOT NULL,
  positive_fold boolean NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ref_exp_fold_idx ON robustness_experiment_folds (experiment_id, fold_index);

CREATE TABLE IF NOT EXISTS dependence_analysis_results (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  analysis_key varchar(128) NOT NULL UNIQUE,
  experiment_id varchar(96) NOT NULL,
  raw_trade_count integer NOT NULL,
  unique_event_count integer NOT NULL,
  unique_cluster_count integer NOT NULL,
  effective_sample_size integer NOT NULL,
  cluster_mean_net_r numeric(12, 4) NOT NULL,
  ci_low numeric(12, 4) NOT NULL,
  ci_high numeric(12, 4) NOT NULL,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS forward_shadow_qualification_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  report_key varchar(96) NOT NULL UNIQUE,
  report_type varchar(16) NOT NULL,
  period_start timestamptz NOT NULL,
  period_end timestamptz NOT NULL,
  total_candidates integer NOT NULL,
  active_evaluations integer NOT NULL,
  completed_outcomes integer NOT NULL,
  ambiguous_outcomes integer NOT NULL,
  summary jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
