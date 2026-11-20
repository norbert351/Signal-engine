CREATE TABLE IF NOT EXISTS market_regime_transitions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  transition_key varchar(96) NOT NULL UNIQUE,
  instrument varchar(32) NOT NULL,
  timeframe varchar(8) NOT NULL,
  dimension varchar(24) NOT NULL,
  from_state varchar(48) NOT NULL,
  to_state varchar(48) NOT NULL,
  duration_in_prior_bars integer NOT NULL,
  transition_timestamp timestamptz NOT NULL,
  regime_version varchar(32) NOT NULL DEFAULT 'regime-v2',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS mrt_inst_tf_ts_idx ON market_regime_transitions (instrument, timeframe, transition_timestamp);

CREATE TABLE IF NOT EXISTS strategy_regime_evaluations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  evaluation_key varchar(128) NOT NULL UNIQUE,
  experiment_id varchar(96) NOT NULL,
  strategy_id varchar(64) NOT NULL,
  timeframe varchar(8) NOT NULL,
  direction varchar(8) NOT NULL,
  trend_state varchar(32) NOT NULL,
  volatility_state varchar(24) NOT NULL,
  structure_state varchar(32) NOT NULL,
  participation_state varchar(32) NOT NULL,
  trade_count integer NOT NULL,
  profit_factor numeric(12, 4) NOT NULL,
  avg_net_r numeric(12, 4) NOT NULL,
  max_drawdown_pct numeric(10, 4) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS sre_strat_tf_idx ON strategy_regime_evaluations (strategy_id, timeframe, trend_state);

CREATE TABLE IF NOT EXISTS specialization_experiments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  experiment_id varchar(96) NOT NULL UNIQUE,
  strategy_id varchar(64) NOT NULL,
  strategy_version varchar(32) NOT NULL,
  timeframe varchar(8) NOT NULL,
  hypothesis text NOT NULL,
  config_hash varchar(64) NOT NULL,
  dataset_hash varchar(64) NOT NULL,
  regime_version varchar(32) NOT NULL DEFAULT 'regime-v2',
  cost_model_version varchar(48) NOT NULL,
  qualification_state varchar(32) NOT NULL,
  enabled boolean NOT NULL DEFAULT false,
  approved boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS specialization_experiment_results (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  result_key varchar(128) NOT NULL UNIQUE,
  experiment_id varchar(96) NOT NULL,
  cost_model_version varchar(48) NOT NULL,
  partition varchar(24) NOT NULL,
  trade_count integer NOT NULL,
  profit_factor numeric(12, 4) NOT NULL,
  avg_net_r numeric(12, 4) NOT NULL,
  max_drawdown_pct numeric(10, 4) NOT NULL,
  ci_low numeric(12, 4),
  ci_high numeric(12, 4),
  failed_checks jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ser_exp_idx ON specialization_experiment_results (experiment_id, cost_model_version);
