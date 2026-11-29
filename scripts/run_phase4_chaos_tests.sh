#!/usr/bin/env bash
set -euo pipefail

echo "=== PHASE 4 STAGING CHAOS TESTS (ONE AT A TIME) ==="

echo "[1/3] Chaos 1: SIGTERM signal-engine-staging-worker-notifications"
docker kill -s SIGTERM signal-engine-staging-worker-notifications >/dev/null
for i in $(seq 1 30); do
  ST=$(docker inspect signal-engine-staging-worker-notifications --format '{{.State.Health.Status}}')
  if [ "$ST" = "healthy" ]; then break; fi
  sleep 2
done
echo "  worker-notifications status: $(docker inspect signal-engine-staging-worker-notifications --format '{{.State.Status}}/{{.State.Health.Status}}')"

echo "[2/3] Chaos 2: Restart signal-engine-staging-redis"
docker restart signal-engine-staging-redis >/dev/null
for i in $(seq 1 30); do
  PONG=$(docker exec signal-engine-staging-redis redis-cli ping 2>/dev/null || true)
  if [ "$PONG" = "PONG" ]; then break; fi
  sleep 1
done
echo "  staging-redis ping: $(docker exec signal-engine-staging-redis redis-cli ping)"

echo "[3/3] Chaos 3: Restart signal-engine-staging-postgres"
docker restart signal-engine-staging-postgres >/dev/null
for i in $(seq 1 30); do
  docker exec signal-engine-staging-postgres sh -c 'pg_isready -U "$POSTGRES_USER" -d "$POSTGRES_DB"' >/dev/null 2>&1 && break
  sleep 1
done
sleep 3
API_HEALTH=$(curl -sf http://127.0.0.1:4401/api/v1/health)
echo "  staging-api health after postgres restart: $API_HEALTH"
echo "CHAOS_TESTS_OK"
