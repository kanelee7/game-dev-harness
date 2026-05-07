#!/usr/bin/env bash
# First-time database setup: creates both databases, enables pgvector, applies all migrations.
set -euo pipefail

CONTAINER="provenance-db"
DEV_URL="postgresql://postgres:postgres@localhost:5432/provenance_dev"
TEST_URL="postgresql://postgres:postgres@localhost:5432/provenance_test"

echo "Creating databases..."
docker exec "$CONTAINER" psql -U postgres -c "CREATE DATABASE provenance_dev;" 2>/dev/null \
  || echo "  provenance_dev already exists, skipping"
docker exec "$CONTAINER" psql -U postgres -c "CREATE DATABASE provenance_test;" 2>/dev/null \
  || echo "  provenance_test already exists, skipping"

echo "Enabling pgvector extension..."
docker exec "$CONTAINER" psql -U postgres -d provenance_dev  -c "CREATE EXTENSION IF NOT EXISTS vector;"
docker exec "$CONTAINER" psql -U postgres -d provenance_test -c "CREATE EXTENSION IF NOT EXISTS vector;"

echo "Applying migrations to dev database..."
DATABASE_URL="$DEV_URL" npx prisma migrate deploy

echo "Applying migrations to test database..."
DATABASE_URL="$TEST_URL" npx prisma migrate deploy

echo "Done. Both databases are ready."
