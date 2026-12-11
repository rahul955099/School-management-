#!/bin/sh
# Runs once, as the PostgreSQL superuser, when the data volume is first created.
# Creates the least-privilege roles described in PHASE-3-ARCHITECTURE.md §6.2.
# Passwords are read from the container environment; none are stored in this file.
set -eu

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname postgres \
  -v migrator_pw="$ACHARYA_MIGRATOR_PASSWORD" \
  -v app_pw="$ACHARYA_APP_PASSWORD" \
  -v platform_pw="$ACHARYA_PLATFORM_PASSWORD" \
  -v backup_pw="$ACHARYA_BACKUP_PASSWORD" <<'SQL'
-- Owns every schema object and runs migrations. Never used by the running API.
CREATE ROLE acharya_migrator LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS NOREPLICATION PASSWORD :'migrator_pw';

-- Runtime roles used by the API. Not owners, no BYPASSRLS, cannot create objects.
CREATE ROLE acharya_app      LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS NOREPLICATION NOINHERIT PASSWORD :'app_pw';
CREATE ROLE acharya_platform LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS NOREPLICATION NOINHERIT PASSWORD :'platform_pw';

-- Anonymous school-registration requests run as this role (SET LOCAL ROLE from the platform pool).
CREATE ROLE acharya_public NOLOGIN NOBYPASSRLS;
GRANT acharya_public TO acharya_platform WITH INHERIT FALSE, SET TRUE;

-- Owners of SECURITY DEFINER functions. NOLOGIN, no BYPASSRLS: their access is granted by
-- explicit row-level-security policies and column privileges in the migrations.
CREATE ROLE acharya_definer_auth  NOLOGIN NOBYPASSRLS;
CREATE ROLE acharya_definer_stats NOLOGIN NOBYPASSRLS;
CREATE ROLE acharya_definer_audit NOLOGIN NOBYPASSRLS;
-- The migrator may hand function ownership to these roles (PostgreSQL 16+: SET without INHERIT).
GRANT acharya_definer_auth, acharya_definer_stats, acharya_definer_audit TO acharya_migrator WITH INHERIT FALSE, SET TRUE;
GRANT acharya_public TO acharya_migrator WITH INHERIT FALSE, SET TRUE;

-- Read-only role for logical backups (pg_dump must see every row).
CREATE ROLE acharya_backup LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE BYPASSRLS NOREPLICATION PASSWORD :'backup_pw';
GRANT pg_read_all_data TO acharya_backup;

-- Safety limits for runtime roles.
ALTER ROLE acharya_app      SET statement_timeout = '5s';
ALTER ROLE acharya_platform SET statement_timeout = '10s';
ALTER ROLE acharya_app      SET idle_in_transaction_session_timeout = '15s';
ALTER ROLE acharya_platform SET idle_in_transaction_session_timeout = '15s';

CREATE DATABASE acharya      OWNER acharya_migrator;
CREATE DATABASE acharya_test OWNER acharya_migrator;

-- Only the roles that need a database may connect to it (PUBLIC loses CONNECT and TEMP).
REVOKE ALL ON DATABASE acharya, acharya_test FROM PUBLIC;
GRANT CONNECT ON DATABASE acharya, acharya_test TO acharya_app, acharya_platform, acharya_backup;
SQL

