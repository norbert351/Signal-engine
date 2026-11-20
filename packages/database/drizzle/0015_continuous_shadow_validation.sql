-- Reversible migration 0015: Continuous Shadow Validation Lifecycle, Jobs, Checkpoints & Reports
-- Up:
ALTER TABLE shadow_signal_evaluations
  ADD COLUMN IF NOT EXISTS lifecycle_state varchar(32) NOT NULL DEFAULT 'DETECTED',
  ADD COLUMN IF NOT EXISTS outcome_status varchar(32) NOT NULL DEFAULT 'PENDING',
  ADD COLUMN IF NOT EXISTS resolved boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS ambiguous boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS exit_price numeric(28,12),
  ADD COLUMN IF NOT EXISTS exit_time timestamptz,
  ADD COLUMN IF NOT EXISTS net_return_pct numeric(12,6),
  ADD COLUMN IF NOT EXISTS net_r numeric(12,4),
  ADD COLUMN IF NOT EXISTS mae_pct numeric(12,4),
  ADD COLUMN IF NOT EXISTS mfe_pct numeric(12,4),
  ADD COLUMN IF NOT EXISTS holding_hours numeric(10,2),
  ADD COLUMN IF NOT EXISTS expires_at timestamptz,
  ADD COLUMN IF NOT EXISTS last_tracked_candle_at timestamptz,
  ADD COLUMN IF NOT EXISTS calculation_version varchar(32) NOT NULL DEFAULT 'shadow-lifecycle-v2';

CREATE INDEX IF NOT EXISTS shadow_sig_outcome_idx ON shadow_signal_evaluations(outcome_status, resolved, evaluated_at DESC);

CREATE TABLE IF NOT EXISTS shadow_signal_transitions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  evaluation_id uuid NOT NULL REFERENCES shadow_signal_evaluations(id) ON DELETE CASCADE,
  from_state varchar(32),
  to_state varchar(32) NOT NULL,
  transition_timestamp timestamptz NOT NULL,
  trigger varchar(96) NOT NULL,
  candle_ref varchar(128) NOT NULL,
  price_evidence numeric(28,12) NOT NULL,
  calculation_version varchar(32) NOT NULL DEFAULT 'shadow-lifecycle-v2',
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT shadow_trans_eval_state_ts_uq UNIQUE (evaluation_id, to_state, transition_timestamp)
);
CREATE INDEX IF NOT EXISTS shadow_trans_eval_idx ON shadow_signal_transitions(evaluation_id, transition_timestamp ASC);

CREATE TABLE IF NOT EXISTS shadow_job_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id varchar(160) NOT NULL UNIQUE,
  job_type varchar(48) NOT NULL DEFAULT 'shadow_cycle',
  status varchar(24) NOT NULL,
  started_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz,
  duration_ms integer,
  instruments_processed integer NOT NULL DEFAULT 0,
  instruments_skipped integer NOT NULL DEFAULT 0,
  timeframes jsonb NOT NULL DEFAULT '[]'::jsonb,
  setups_detected integer NOT NULL DEFAULT 0,
  evaluations_created integer NOT NULL DEFAULT 0,
  outcomes_updated integer NOT NULL DEFAULT 0,
  error_message text,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS shadow_job_runs_started_idx ON shadow_job_runs(started_at DESC);

CREATE TABLE IF NOT EXISTS shadow_checkpoints (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  symbol varchar(32) NOT NULL,
  timeframe varchar(8) NOT NULL,
  last_candle_close_time timestamptz NOT NULL,
  last_snapshot_id varchar(64),
  last_job_id varchar(160),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT shadow_ckpt_sym_tf_uq UNIQUE (symbol, timeframe)
);

CREATE TABLE IF NOT EXISTS shadow_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  report_key varchar(160) NOT NULL UNIQUE,
  report_type varchar(16) NOT NULL,
  period_start timestamptz NOT NULL,
  period_end timestamptz NOT NULL,
  calculation_version varchar(32) NOT NULL,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  generated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS shadow_reports_type_gen_idx ON shadow_reports(report_type, generated_at DESC);
