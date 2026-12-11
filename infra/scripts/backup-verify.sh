#!/bin/sh
# Backup + restore verification. Runs INSIDE the Postgres container (local socket):
#   docker exec -i acharya-postgres-1 sh -s -- acharya < infra/scripts/backup-verify.sh
# Arguments: [source database, default acharya] [keep: 1 keeps the dump files]
#
# 1. Full dump as acharya_backup (read-only, BYPASSRLS so RLS cannot silently drop rows).
# 2. Independent dump of the audit log alone (separate file, separate checksum).
# 3. SHA-256 of both, re-checked before restore.
# 4. Restore the full dump into a scratch database.
# 5. Compare every table's row count, RLS (enabled + forced) and policy count with the source.
# 6. Recompute the audit hash chains on the restored copy.
# 7. Check the audit-only dump lists the audit tables and their data.
# 8. Drop the scratch database (and the dump files unless keep=1).
# Prints "BACKUP-VERIFY: PASS" only if every step succeeded; exits non-zero otherwise.
set -eu

SRC="${1:-acharya}"
KEEP="${2:-0}"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
DIR="/backups/verify-${SRC}-${STAMP}"
SCRATCH="restore_verify_${STAMP#*T}"
SCRATCH="$(echo "$SCRATCH" | tr 'A-Z' 'a-z')"
PSQL="psql -X -v ON_ERROR_STOP=1 -At -U postgres"

fail() { echo "FAIL: $*" >&2; exit 1; }
cleanup() { $PSQL -d postgres -c "DROP DATABASE IF EXISTS ${SCRATCH} WITH (FORCE)" >/dev/null 2>&1 || true; }
trap cleanup EXIT

mkdir -p "$DIR"
cd "$DIR"

pg_dump -U acharya_backup -d "$SRC" -Fc --no-password -f full.dump
pg_dump -U acharya_backup -d "$SRC" -Fc --no-password -t public.audit_events -t public.audit_chain_heads -f audit.dump
sha256sum full.dump audit.dump > SHA256SUMS
sha256sum -c SHA256SUMS >/dev/null || fail "checksum mismatch"
echo "OK dumps written and checksummed ($(du -k full.dump | cut -f1) KiB full, $(du -k audit.dump | cut -f1) KiB audit)"

$PSQL -d postgres -c "CREATE DATABASE ${SCRATCH} OWNER acharya_migrator" >/dev/null
pg_restore -U postgres -d "$SCRATCH" --exit-on-error full.dump
echo "OK restored into ${SCRATCH}"

COUNTS="SELECT table_name || '=' || (xpath('/row/c/text()', query_to_xml(format('SELECT count(*) AS c FROM %I.%I', table_schema, table_name), false, true, '')))[1]::text
        FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE' ORDER BY 1"
$PSQL -d "$SRC" -c "$COUNTS" > counts.source
$PSQL -d "$SCRATCH" -c "$COUNTS" > counts.restored
diff counts.source counts.restored >/dev/null || { diff counts.source counts.restored >&2; fail "row counts differ"; }
echo "OK row counts match for $(wc -l < counts.source) tables"

RLS="SELECT c.relname || ':' || c.relrowsecurity || ':' || c.relforcerowsecurity || ':' || (SELECT count(*) FROM pg_policy p WHERE p.polrelid = c.oid)
     FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relkind = 'r' ORDER BY 1"
$PSQL -d "$SRC" -c "$RLS" > rls.source
$PSQL -d "$SCRATCH" -c "$RLS" > rls.restored
diff rls.source rls.restored >/dev/null || { diff rls.source rls.restored >&2; fail "RLS settings or policies differ"; }
echo "OK RLS (enabled, forced) and $(awk -F: '{s+=$4} END {print s}' rls.restored) policies restored"

DEFINER="SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
         WHERE p.prosecdef AND n.nspname IN ('auth','stats','audit')
           AND (p.proconfig IS NULL OR NOT 'search_path=pg_catalog, pg_temp' = ANY (p.proconfig)
                OR has_function_privilege('public', p.oid, 'EXECUTE'))"
[ "$($PSQL -d "$SCRATCH" -c "$DEFINER")" = "0" ] || fail "restored SECURITY DEFINER functions lost search_path or EXECUTE restrictions"
echo "OK SECURITY DEFINER functions keep fixed search_path and restricted EXECUTE"

BAD="$($PSQL -d "$SCRATCH" -c "SELECT count(*) FROM audit.verify_chains() WHERE NOT valid")"
CHAINS="$($PSQL -d "$SCRATCH" -c "SELECT count(*) FROM audit.verify_chains()")"
[ "$BAD" = "0" ] || fail "${BAD} audit chain(s) invalid after restore"
echo "OK audit hash chains valid after restore (${CHAINS} chains)"

pg_restore -l audit.dump > audit.toc
grep -q "TABLE DATA public audit_events" audit.toc || fail "audit dump has no audit_events data"
grep -q "TABLE DATA public audit_chain_heads" audit.toc || fail "audit dump has no audit_chain_heads data"
echo "OK independent audit dump contains audit_events and audit_chain_heads"

cleanup
if [ "$KEEP" = "1" ]; then echo "Dumps kept in ${DIR} (docker volume acharya_backups)"; else cd / && rm -rf "$DIR"; fi
echo "BACKUP-VERIFY: PASS"
