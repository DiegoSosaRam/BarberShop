#!/usr/bin/env bash
# Levanta un Postgres temporal, aplica migraciones + seed y corre las pruebas.
# Uso: ./supabase/tests/correr.sh   (requiere Postgres 15+ instalado localmente)
set -eo pipefail
DIR="$(cd "$(dirname "$0")/.." && pwd)"
PGBIN="${PGBIN:-$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)}"
TMP="$(mktemp -d)"
PORT="${PORT:-54329}"
RUN=""
if [ "$(id -u)" = "0" ]; then chown -R postgres "$TMP"; RUN="sudo -u postgres"; fi
trap '$RUN "$PGBIN/pg_ctl" -D "$TMP/data" stop -m immediate >/dev/null 2>&1 || true; rm -rf "$TMP"' EXIT
$RUN "$PGBIN/initdb" -D "$TMP/data" -U postgres -A trust >/dev/null
$RUN "$PGBIN/pg_ctl" -D "$TMP/data" -o "-p $PORT -k $TMP" -l "$TMP/log" start -w >/dev/null

PSQL=(psql -h "$TMP" -p "$PORT" -U postgres -d postgres -v ON_ERROR_STOP=1 -q)
"${PSQL[@]}" -f "$DIR/tests/00_stub_supabase.sql"
for f in "$DIR"/migrations/*.sql; do echo "→ $(basename "$f")"; "${PSQL[@]}" -f "$f"; done
"${PSQL[@]}" -f "$DIR/seed.sql"
for f in "$DIR"/tests/0[1-9]_*.sql; do
  echo "── $(basename "$f")"
  "${PSQL[@]}" -f "$f" 2>&1 | sed 's/^psql:.*NOTICE:  //'
done
echo "✔ todas las pruebas pasaron"
