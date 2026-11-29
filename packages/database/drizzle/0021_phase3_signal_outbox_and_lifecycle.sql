ALTER TABLE notification_deliveries
  ADD COLUMN IF NOT EXISTS reply_to_message_id varchar(128),
  ADD COLUMN IF NOT EXISTS dead_lettered_at timestamptz,
  ADD COLUMN IF NOT EXISTS metadata jsonb NOT NULL DEFAULT '{}'::jsonb;

CREATE TABLE IF NOT EXISTS signal_output_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  signal_id varchar(64) NOT NULL UNIQUE,
  symbol varchar(32) NOT NULL,
  direction varchar(8) NOT NULL,
  timeframe varchar(8) NOT NULL,
  candle_close_time timestamptz NOT NULL,
  strategy_id varchar(64) NOT NULL,
  strategy_version varchar(32) NOT NULL,
  strategy_tier varchar(32) NOT NULL,
  spec_hash varchar(64) NOT NULL,
  is_synthetic boolean NOT NULL DEFAULT false,
  regime varchar(48) NOT NULL,
  entry_price numeric(28, 12) NOT NULL,
  stop_loss numeric(28, 12) NOT NULL,
  targets jsonb NOT NULL DEFAULT '[]'::jsonb,
  reward_risk numeric(12, 4) NOT NULL,
  risk_pct_of_price numeric(10, 4) NOT NULL,
  status varchar(32) NOT NULL DEFAULT 'OPEN',
  realized_net_r numeric(12, 4),
  telegram_message_id varchar(128),
  expires_at timestamptz NOT NULL,
  data_freshness_seconds integer NOT NULL DEFAULT 0,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS sor_strategy_created_idx ON signal_output_records (strategy_id, created_at DESC);
CREATE INDEX IF NOT EXISTS sor_status_synth_idx ON signal_output_records (status, is_synthetic, created_at DESC);

CREATE TABLE IF NOT EXISTS signal_gate_rejections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  signal_id varchar(64) NOT NULL,
  strategy_id varchar(64) NOT NULL,
  symbol varchar(32) NOT NULL,
  timeframe varchar(8) NOT NULL,
  direction varchar(8) NOT NULL,
  primary_reason varchar(64) NOT NULL,
  reason_codes jsonb NOT NULL DEFAULT '[]'::jsonb,
  is_synthetic boolean NOT NULL DEFAULT false,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS sgr_created_idx ON signal_gate_rejections (created_at DESC);

CREATE TABLE IF NOT EXISTS signal_lifecycle_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  signal_id varchar(64) NOT NULL REFERENCES signal_output_records(signal_id) ON DELETE CASCADE,
  event_type varchar(32) NOT NULL,
  price numeric(28, 12),
  realized_net_r numeric(12, 4),
  note text,
  telegram_reply_message_id varchar(128),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS sle_signal_created_idx ON signal_lifecycle_events (signal_id, created_at ASC);

CREATE TABLE IF NOT EXISTS notification_dead_letters (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  outbox_id uuid NOT NULL,
  signal_id uuid,
  channel varchar(20) NOT NULL DEFAULT 'telegram',
  destination varchar(128) NOT NULL,
  event_type varchar(32) NOT NULL,
  event_key varchar(240),
  message text,
  attempts integer NOT NULL DEFAULT 0,
  last_error text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ndl_created_idx ON notification_dead_letters (created_at DESC);

CREATE TABLE IF NOT EXISTS bot_runtime_state (
  key varchar(64) PRIMARY KEY,
  paused boolean NOT NULL DEFAULT false,
  updated_by varchar(64),
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO bot_runtime_state (key, paused, updated_by)
VALUES ('telegram_signal_delivery', false, 'migration_0021')
ON CONFLICT (key) DO NOTHING;
