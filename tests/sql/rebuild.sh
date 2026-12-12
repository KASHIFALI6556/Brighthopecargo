#!/bin/bash
# start postgres if needed, drop/recreate bhc_test, apply stubs + all migrations
PGBIN=/usr/lib/postgresql/16/bin
export PGDATA=/home/claude/work/pgdata PGHOST=/tmp PGUSER=postgres
if [ ! -d $PGDATA ]; then su postgres -c "$PGBIN/initdb -D $PGDATA -A trust" >/dev/null 2>&1 || { mkdir -p $PGDATA; chown postgres $PGDATA; su postgres -c "$PGBIN/initdb -D $PGDATA -A trust" >/dev/null; }; fi
chown -R postgres $PGDATA
pg_isready -q -h /tmp || su postgres -c "$PGBIN/pg_ctl -D $PGDATA -o '-k /tmp -c listen_addresses=' -l /tmp/pg.log start -w" >/dev/null
psql -q -d postgres -c "drop database if exists bhc_test" -c "create database bhc_test" 2>&1 | grep -v NOTICE
psql -q -d postgres -c "alter database bhc_test set search_path = \"\$user\", public, extensions"
psql -q -d bhc_test -v ON_ERROR_STOP=1 -f /home/claude/work/harness/stubs.sql 2>&1 | grep -iv notice
for f in /home/claude/work/bright-hope-cargo/supabase/migrations/*.sql; do
  out=$(psql -q -d bhc_test -v ON_ERROR_STOP=1 -f $f 2>&1 | grep -iv "notice\|^$"); [ -n "$out" ] && { echo "== $(basename $f)"; echo "$out"; break; }
done; echo rebuild-done
