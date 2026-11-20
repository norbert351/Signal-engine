-- Migration 0016: Canonical Market Events, Signal Identity, Registry, Clusters & Rejections
-- Up (idempotent):

CREATE TABLE IF NOT EXISTS market_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_key varchar(96) NOT NULL UNIQUE,
  instrument varchar(32) NOT NULL,
  provider varchar(32) NOT NULL,
  event_type varchar(48) NOT NULL,
  direction varchar(16) NOT NULL,
  timeframe varchar(8) NOT NULL,
  origin_timestamp timestamptz NOT NULL,
  confirmation_timestamp timestamptz NOT NULL,
  expires_at_timestamp timestamptz NOT NULL,
  reference_price numeric(28,12) NOT NULL,
  structural_level numeric(28,12) NOT NULL,
  parent_event_key varchar(96),
  detection_version varchar(32) NOT NULL DEFAULT 'evt-v1',
  state varchar(24) NOT NULL DEFAULT 'ACTIVE',
  event_metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS mkt_events_inst_tf_conf_idx ON market_events(instrument, timeframe, confirmation_timestamp);
CREATE INDEX IF NOT EXISTS mkt_events_type_state_exp_idx ON market_events(event_type, state, expires_at_timestamp);

CREATE TABLE IF NOT EXISTS market_event_transitions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES market_events(id) ON DELETE CASCADE,
  event_key varchar(96) NOT NULL,
  from_state varchar(24),
  to_state varchar(24) NOT NULL,
  transition_timestamp timestamptz NOT NULL,
  reason varchar(128) NOT NULL,
  candle_ref varchar(128),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT mkt_event_trans_uq UNIQUE (event_id, to_state, transition_timestamp)
);
CREATE INDEX IF NOT EXISTS mkt_event_trans_key_idx ON market_event_transitions(event_key, transition_timestamp);

CREATE TABLE IF NOT EXISTS market_event_clusters (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cluster_key varchar(96) NOT NULL UNIQUE,
  cluster_version varchar(32) NOT NULL DEFAULT 'cluster-v1',
  detection_timestamp timestamptz NOT NULL,
  window_ms integer NOT NULL,
  timeframe varchar(8) NOT NULL,
  dominant_direction varchar(16) NOT NULL,
  lead_instrument varchar(32),
  member_event_keys jsonb NOT NULL DEFAULT '[]'::jsonb,
  member_instruments jsonb NOT NULL DEFAULT '[]'::jsonb,
  directional_alignment_pct numeric(6,2) NOT NULL,
  avg_btc_correlation numeric(8,4),
  evidence_strength integer NOT NULL DEFAULT 0,
  notes jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS mkt_event_clusters_ts_idx ON market_event_clusters(detection_timestamp);

CREATE TABLE IF NOT EXISTS strategy_signals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  signal_key varchar(96) NOT NULL UNIQUE,
  event_id uuid NOT NULL REFERENCES market_events(id) ON DELETE RESTRICT,
  event_key varchar(96) NOT NULL,
  strategy_id varchar(64) NOT NULL,
  strategy_version integer NOT NULL,
  config_hash varchar(64) NOT NULL,
  instrument varchar(32) NOT NULL,
  provider varchar(32) NOT NULL,
  timeframe varchar(8) NOT NULL,
  direction varchar(8) NOT NULL,
  status varchar(32) NOT NULL DEFAULT 'SHADOW_CANDIDATE',
  entry_price numeric(28,12) NOT NULL,
  stop_loss numeric(28,12) NOT NULL,
  targets jsonb NOT NULL DEFAULT '[]'::jsonb,
  evaluated_at timestamptz NOT NULL,
  expires_at timestamptz NOT NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT strat_sig_event_strat_uq UNIQUE (event_key, strategy_id, strategy_version, direction, timeframe)
);
CREATE INDEX IF NOT EXISTS strat_sig_inst_strat_idx ON strategy_signals(instrument, strategy_id, evaluated_at);

CREATE TABLE IF NOT EXISTS strategy_signal_transitions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  signal_id uuid NOT NULL REFERENCES strategy_signals(id) ON DELETE CASCADE,
  signal_key varchar(96) NOT NULL,
  from_state varchar(32),
  to_state varchar(32) NOT NULL,
  transition_timestamp timestamptz NOT NULL,
  reason varchar(128) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT strat_sig_trans_uq UNIQUE (signal_id, to_state, transition_timestamp)
);

CREATE TABLE IF NOT EXISTS strategy_evaluation_registry (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  strategy_id varchar(64) NOT NULL UNIQUE,
  strategy_version integer NOT NULL,
  config_hash varchar(64) NOT NULL,
  enabled boolean NOT NULL DEFAULT false,
  approved boolean NOT NULL DEFAULT false,
  is_research_only boolean NOT NULL DEFAULT false,
  applicable_instruments jsonb NOT NULL DEFAULT '["*"]'::jsonb,
  applicable_timeframes jsonb NOT NULL DEFAULT '[]'::jsonb,
  required_event_types jsonb NOT NULL DEFAULT '[]'::jsonb,
  required_data_fields jsonb NOT NULL DEFAULT '[]'::jsonb,
  required_intelligence_context jsonb NOT NULL DEFAULT '[]'::jsonb,
  risk_constraints jsonb NOT NULL DEFAULT '{}'::jsonb,
  reentry_policy jsonb NOT NULL DEFAULT '{}'::jsonb,
  validation_version varchar(32) NOT NULL DEFAULT 'sig-pipe-v2',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS strategy_rejections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  rejection_key varchar(96) NOT NULL UNIQUE,
  event_key varchar(96),
  strategy_id varchar(64) NOT NULL,
  strategy_version integer NOT NULL,
  instrument varchar(32) NOT NULL,
  timeframe varchar(8) NOT NULL,
  direction varchar(8),
  rejection_code varchar(48) NOT NULL,
  stage varchar(32) NOT NULL,
  reason text NOT NULL,
  evaluated_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS strat_rej_code_eval_idx ON strategy_rejections(rejection_code, evaluated_at);
CREATE INDEX IF NOT EXISTS strat_rej_inst_strat_idx ON strategy_rejections(instrument, strategy_id, evaluated_at);
