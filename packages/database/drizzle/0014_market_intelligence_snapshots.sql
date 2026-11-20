-- Reversible migration 0014: Market Intelligence Snapshots, Regimes, Cross-Market & Shadow Evaluations
-- Up:
CREATE TABLE IF NOT EXISTS market_intelligence_snapshots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  snapshot_id varchar(64) NOT NULL UNIQUE,
  symbol varchar(32) NOT NULL,
  market varchar(16) NOT NULL,
  provider varchar(32) NOT NULL,
  snapshot_timestamp timestamptz NOT NULL,
  data_quality_state varchar(24) NOT NULL,
  intelligence_state varchar(24) NOT NULL,
  ai_status varchar(24) NOT NULL DEFAULT 'AI_UNAVAILABLE',
  primary_regime varchar(32) NOT NULL,
  higher_timeframe_bias varchar(24) NOT NULL,
  structural_alignment varchar(32) NOT NULL,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  calculation_versions jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS mis_symbol_ts_idx ON market_intelligence_snapshots(symbol, snapshot_timestamp DESC);

CREATE TABLE IF NOT EXISTS market_regime_observations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  symbol varchar(32) NOT NULL,
  timeframe varchar(8) NOT NULL,
  observed_at timestamptz NOT NULL,
  regime varchar(32) NOT NULL,
  volatility_state varchar(24) NOT NULL,
  directional_bias varchar(16) NOT NULL,
  evidence_strength integer NOT NULL,
  data_quality_state varchar(24) NOT NULL,
  metrics jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS mro_sym_tf_ts_idx ON market_regime_observations(symbol, timeframe, observed_at DESC);

CREATE TABLE IF NOT EXISTS cross_market_relationships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  symbol_a varchar(32) NOT NULL,
  symbol_b varchar(32) NOT NULL,
  timeframe varchar(8) NOT NULL,
  observed_at timestamptz NOT NULL,
  window_bars integer NOT NULL,
  sample_size integer NOT NULL,
  pearson_correlation numeric(8,4),
  spearman_correlation numeric(8,4),
  stability varchar(24) NOT NULL,
  relative_strength_pct numeric(10,4),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS xmk_pair_tf_ts_idx ON cross_market_relationships(symbol_a, symbol_b, timeframe, observed_at DESC);

CREATE TABLE IF NOT EXISTS shadow_signal_evaluations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  evaluation_key varchar(180) NOT NULL UNIQUE,
  snapshot_id varchar(64) NOT NULL,
  symbol varchar(32) NOT NULL,
  timeframe varchar(8) NOT NULL,
  strategy_key varchar(64) NOT NULL,
  strategy_version integer NOT NULL,
  direction varchar(8) NOT NULL,
  eligible boolean NOT NULL,
  hard_blockers jsonb NOT NULL DEFAULT '[]'::jsonb,
  advisory_warnings jsonb NOT NULL DEFAULT '[]'::jsonb,
  preserved_levels jsonb NOT NULL DEFAULT '{}'::jsonb,
  explanation jsonb NOT NULL DEFAULT '{}'::jsonb,
  evaluated_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS shadow_sig_sym_strat_idx ON shadow_signal_evaluations(symbol, strategy_key, evaluated_at DESC);
