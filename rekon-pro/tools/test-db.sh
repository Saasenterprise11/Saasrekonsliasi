#!/usr/bin/env bash
# Menguji migrasi Supabase di PostgreSQL lokal (butuh postgresql terpasang). Pakai: bash tools/test-db.sh
set -euo pipefail
cd "$(dirname "$0")/../supabase"
DB=rekon_test
PSQL="psql -X -q -v ON_ERROR_STOP=1 -d $DB"
run() { if [ "$(id -u)" = 0 ]; then su postgres -c "$1"; else bash -c "$1"; fi; }
run "pg_lsclusters >/dev/null 2>&1 && pg_ctlcluster \$(pg_lsclusters -h | awk 'NR==1{print \$1\" \"\$2}') start 2>/dev/null || true"
run "dropdb --if-exists $DB && createdb $DB"
run "$PSQL -f $PWD/tests/stub_supabase.sql"
for f in migrations/*.sql; do echo "→ $f"; run "$PSQL -f $PWD/$f"; done
run "$PSQL -f $PWD/tests/rls_test.sql"
