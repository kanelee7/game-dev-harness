#!/usr/bin/env bash
# Drops and recreates the test database with a clean schema. Run before integration test suites.
set -euo pipefail

CONTAINER="provenance-db"
TEST_DB="provenance_test"
TEST_URL="postgresql://postgres:postgres@localhost:5432/${TEST_DB}"

echo "Resetting ${TEST_DB}..."
docker exec "$CONTAINER" psql -U postgres -c "DROP DATABASE IF EXISTS ${TEST_DB};"
docker exec "$CONTAINER" psql -U postgres -c "CREATE DATABASE ${TEST_DB};"
docker exec "$CONTAINER" psql -U postgres -d "${TEST_DB}" -c "CREATE EXTENSION IF NOT EXISTS vector;"

echo "Applying migrations..."
DATABASE_URL="$TEST_URL" npx prisma migrate deploy

echo "Test database ready."
