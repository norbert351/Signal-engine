CREATE TABLE IF NOT EXISTS risk_model_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  version varchar(48) NOT NULL UNIQUE,
  config_hash varchar(64) NOT NULL,
  specification jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS risk_assessments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  assessment_key varchar(96) NOT NULL UNIQUE,
  signal_key varchar(96) NOT NULL,
  risk_model_version varchar(48) NOT NULL,
  config_hash varchar(64) NOT NULL,
  valid boolean NOT NULL,
  initial_risk jsonb NOT NULL,
  position_sizing jsonb NOT NULL,
  portfolio_limits jsonb,
  rejections jsonb NOT NULL DEFAULT '[]'::jsonb,
  warnings jsonb NOT NULL DEFAULT '[]'::jsonb,
  actual_user_account_exposure_known boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS risk_assess_sig_idx ON risk_assessments (signal_key, created_at);

CREATE TABLE IF NOT EXISTS hypothetical_positions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  position_key varchar(128) NOT NULL UNIQUE,
  experiment_id varchar(96) NOT NULL,
  signal_key varchar(96) NOT NULL,
  strategy_id varchar(64) NOT NULL,
  instrument varchar(32) NOT NULL,
  timeframe varchar(8) NOT NULL,
  direction varchar(8) NOT NULL,
  entry_timestamp timestamptz NOT NULL,
  exit_timestamp timestamptz,
  entry_price numeric(28, 12) NOT NULL,
  stop_loss_price numeric(28, 12) NOT NULL,
  effective_stop_loss_price numeric(28, 12) NOT NULL,
  targets jsonb NOT NULL DEFAULT '[]'::jsonb,
  status varchar(32) NOT NULL,
  resolved boolean NOT NULL,
  ambiguous boolean NOT NULL,
  cost_model_version varchar(48) NOT NULL,
  gross_return_pct numeric(12, 4),
  net_return_pct numeric(12, 4),
  realized_r numeric(12, 4),
  net_r numeric(12, 4),
  exit_legs jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS hypo_pos_exp_strat_idx ON hypothetical_positions (experiment_id, strategy_id, entry_timestamp);
CREATE INDEX IF NOT EXISTS hypo_pos_inst_idx ON hypothetical_positions (instrument, entry_timestamp);

CREATE TABLE IF NOT EXISTS trade_excursions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  position_key varchar(128) NOT NULL UNIQUE,
  mae_price numeric(28, 12) NOT NULL,
  mfe_price numeric(28, 12) NOT NULL,
  mae_pct numeric(12, 4) NOT NULL,
  mfe_pct numeric(12, 4) NOT NULL,
  mae_r numeric(12, 4) NOT NULL,
  mfe_r numeric(12, 4) NOT NULL,
  time_to_mae_ms integer NOT NULL,
  time_to_mfe_ms integer NOT NULL,
  holding_hours numeric(12, 2) NOT NULL,
  uncaptured_favorable_r numeric(12, 4),
  had_large_mfe_before_stop boolean NOT NULL DEFAULT false,
  immediate_adverse_move boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS portfolio_equity_snapshots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  experiment_id varchar(96) NOT NULL,
  snapshot_timestamp timestamptz NOT NULL,
  equity numeric(18, 2) NOT NULL,
  peak_equity numeric(18, 2) NOT NULL,
  drawdown_pct numeric(10, 4) NOT NULL,
  open_positions integer NOT NULL,
  trade_id varchar(128) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS port_eq_exp_ts_trade_uq ON portfolio_equity_snapshots (experiment_id, snapshot_timestamp, trade_id);

CREATE TABLE IF NOT EXISTS drawdown_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  experiment_id varchar(96) NOT NULL,
  peak_timestamp timestamptz NOT NULL,
  trough_timestamp timestamptz NOT NULL,
  recovery_timestamp timestamptz,
  peak_equity numeric(18, 2) NOT NULL,
  trough_equity numeric(18, 2) NOT NULL,
  drawdown_pct numeric(10, 4) NOT NULL,
  duration_to_trough_hours numeric(12, 2) NOT NULL,
  recovery_duration_hours numeric(12, 2),
  total_under_water_hours numeric(12, 2) NOT NULL,
  contributing_symbols jsonb NOT NULL DEFAULT '[]'::jsonb,
  trade_count_in_drawdown integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS dd_events_exp_idx ON drawdown_events (experiment_id, drawdown_pct);

CREATE TABLE IF NOT EXISTS strategy_risk_diagnostics (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  experiment_id varchar(96) NOT NULL UNIQUE,
  strategy_id varchar(64) NOT NULL,
  cost_model_version varchar(48) NOT NULL,
  dataset_hash varchar(64) NOT NULL,
  config_hash varchar(64) NOT NULL,
  qualification_state varchar(32) NOT NULL,
  summary jsonb NOT NULL DEFAULT '{}'::jsonb,
  failure_attribution jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS strat_risk_diag_strat_idx ON strategy_risk_diagnostics (strategy_id, created_at);
