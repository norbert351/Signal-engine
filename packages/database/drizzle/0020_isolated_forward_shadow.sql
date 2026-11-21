CREATE TABLE IF NOT EXISTS research_forward_experiments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  experiment_id varchar(96) NOT NULL UNIQUE,
  experiment_version varchar(32) NOT NULL,
  strategy_reference varchar(128) NOT NULL,
  configuration_hash varchar(64) NOT NULL,
  state varchar(32) NOT NULL DEFAULT 'DRAFT',
  started_at timestamptz,
  paused_at timestamptz,
  last_ingestion_at timestamptz,
  last_evaluation_at timestamptz,
  last_outcome_at timestamptz,
  last_reconciliation_at timestamptz,
  config jsonb NOT NULL DEFAULT '{}'::jsonb,
  checkpoint jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS research_forward_signals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  signal_key varchar(128) NOT NULL UNIQUE,
  research_experiment_id varchar(96) NOT NULL REFERENCES research_forward_experiments(experiment_id),
  configuration_hash varchar(64) NOT NULL,
  dataset_or_stream_identity varchar(96) NOT NULL,
  instrument varchar(24) NOT NULL,
  timeframe varchar(12) NOT NULL,
  event_id varchar(128) NOT NULL,
  cluster_id varchar(128) NOT NULL,
  regime_snapshot_id varchar(128) NOT NULL,
  transition_id varchar(128),
  evaluation_timestamp timestamptz NOT NULL,
  candle_open_timestamp timestamptz NOT NULL,
  candle_close_timestamp timestamptz NOT NULL,
  ingestion_timestamp timestamptz NOT NULL,
  processing_timestamp timestamptz NOT NULL,
  data_quality_state varchar(24) NOT NULL,
  decision varchar(32) NOT NULL,
  rejection_reason varchar(96),
  risk_assessment jsonb NOT NULL DEFAULT '{}'::jsonb,
  hypothetical_position_size numeric(18, 6) NOT NULL DEFAULT 0,
  hypothetical_initial_risk_pct numeric(10, 4) NOT NULL DEFAULT 0,
  entry_price numeric(24, 8) NOT NULL,
  stop_loss_price numeric(24, 8) NOT NULL,
  target_price numeric(24, 8) NOT NULL,
  cost_model varchar(48) NOT NULL,
  outcome_status varchar(32) NOT NULL DEFAULT 'PENDING_OUTCOME',
  realized_net_r numeric(12, 4),
  outcome_resolution_timestamp timestamptz,
  reconciliation_status varchar(32) NOT NULL DEFAULT 'PENDING',
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS rfs_exp_eval_idx ON research_forward_signals (research_experiment_id, evaluation_timestamp);
CREATE INDEX IF NOT EXISTS rfs_exp_outcome_idx ON research_forward_signals (research_experiment_id, outcome_status);

CREATE TABLE IF NOT EXISTS research_forward_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  research_experiment_id varchar(96) NOT NULL,
  event_type varchar(48) NOT NULL,
  previous_state varchar(32),
  new_state varchar(32),
  reason text NOT NULL,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS rfal_exp_created_idx ON research_forward_audit_logs (research_experiment_id, created_at);
