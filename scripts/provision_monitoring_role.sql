-- Least-privilege PostgreSQL role for Experiment Monitoring & Evidence Quality Intelligence.
-- Safe to run idempotently. Never embeds passwords in source control.
-- To set/rotate password at provisioning time:
--   psql "$ADMIN_DATABASE_URL" -v ON_ERROR_STOP=1 -c "SET app.monitor_password = '<STRONG_RANDOM_PASSWORD>';" -f scripts/provision_monitoring_role.sql
-- (Or pass it in a single session before `\i scripts/provision_monitoring_role.sql`.)

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'signal_monitor') THEN
    CREATE ROLE signal_monitor WITH
      NOSUPERUSER
      NOCREATEDB
      NOCREATEROLE
      NOREPLICATION
      NOBYPASSRLS
      LOGIN;
  ELSE
    ALTER ROLE signal_monitor WITH
      NOSUPERUSER
      NOCREATEDB
      NOCREATEROLE
      NOREPLICATION
      NOBYPASSRLS
      LOGIN;
  END IF;
END $$;

DO $$
DECLARE
  pw text := current_setting('app.monitor_password', true);
BEGIN
  IF pw IS NOT NULL AND length(pw) > 0 THEN
    EXECUTE format('ALTER ROLE signal_monitor WITH PASSWORD %L', pw);
  END IF;
END $$;

GRANT USAGE ON SCHEMA public TO signal_monitor;
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM signal_monitor;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM signal_monitor;

-- Read-only access to authoritative experiment & safety-state tables
GRANT SELECT ON
  public.research_forward_experiments,
  public.research_forward_signals,
  public.research_forward_daily_snapshots,
  public.bot_runtime_state,
  public.instruments
TO signal_monitor;

-- Append-only monitoring run & assessment tables (SELECT needed for RETURNING / duplicate lookup)
GRANT SELECT, INSERT ON
  public.research_monitoring_runs,
  public.research_experiment_assessments
TO signal_monitor;

-- Daily report upsert table (SELECT, INSERT, UPDATE; no DELETE)
GRANT SELECT, INSERT, UPDATE ON
  public.research_monitoring_daily_reports
TO signal_monitor;
