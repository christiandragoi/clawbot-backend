#!/bin/sh
# entrypoint.sh — runs inside the API container
# 1. Waits for Postgres
# 2. Runs migrations
# 3. Seeds sources (idempotent)
# 4. Starts the Node server

set -e

echo "⏳ Waiting for database..."
until pg_isready -h db -U clawbot -d clawbot_os; do
  sleep 1
done
echo "✅ Database ready"

echo "🗄  Running migrations..."
node dist/db/migrate.js
echo "✅ Migrations complete"

echo "🌱 Seeding sources (idempotent)..."
# We call the seed endpoint after the server starts, so just note it here
# The server does this on first boot via the SEED_ON_START env

echo "🚀 Starting Clawbot API..."
exec node dist/server.js
