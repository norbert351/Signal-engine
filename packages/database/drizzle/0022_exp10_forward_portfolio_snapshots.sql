CREATE TABLE IF NOT EXISTS research_forward_daily_snapshots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  research_experiment_id varchar(96) NOT NULL REFERENCES research_forward_experiments(experiment_id),
  snapshot_date_utc varchar(10) NOT NULL,
  configuration_hash varchar(64) NOT NULL,
  open_positions integer NOT NULL DEFAULT 0,
  closed_trades integer NOT NULL DEFAULT 0,
  equity_20bps numeric(14, 6) NOT NULL DEFAULT 1.0,
  equity_30bps numeric(14, 6) NOT NULL DEFAULT 1.0,
  drawdown_20bps_pct numeric(8, 4) NOT NULL DEFAULT 0.0,
  drawdown_30bps_pct numeric(8, 4) NOT NULL DEFAULT 0.0,
  healthy_symbols integer NOT NULL DEFAULT 0,
  missing_symbols jsonb NOT NULL DEFAULT '[]'::jsonb,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS rfds_exp_date_uq
  ON research_forward_daily_snapshots (research_experiment_id, snapshot_date_utc);
CREATE INDEX IF NOT EXISTS rfds_exp_created_idx
  ON research_forward_daily_snapshots (research_experiment_id, created_at);
