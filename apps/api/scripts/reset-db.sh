#!/bin/sh
# DEVELOPMENT/TEST ONLY: drops and recreates a database in the local Docker PostgreSQL.
# Usage: sh scripts/reset-db.sh acharya|acharya_test
set -eu
DB="${1:?database name}"
case "$DB" in acharya|acharya_test) ;; *) echo "refusing to reset $DB" >&2; exit 1;; esac
docker exec "${PG_CONTAINER:-acharya-postgres-1}" psql -U postgres -v ON_ERROR_STOP=1 -q \
  -c "DROP DATABASE IF EXISTS $DB WITH (FORCE)" \
  -c "CREATE DATABASE $DB OWNER acharya_migrator" \
  -c "REVOKE ALL ON DATABASE $DB FROM PUBLIC" \
  -c "GRANT CONNECT ON DATABASE $DB TO acharya_app, acharya_platform, acharya_backup"
echo "reset $DB"
