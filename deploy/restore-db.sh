#!/usr/bin/env bash
# Replaces the WHOLE production database with a backup made by deploy/backup-db.sh.
#   bash deploy/restore-db.sh                         list the available backups
#   bash deploy/restore-db.sh ~/backups/wei-....dump  restore this one
# Everything entered since that backup is lost: a fresh backup of the current state is
# made first (safety net), so a wrong restore can itself be undone.
set -euo pipefail

BACKUP_DIR="$HOME/backups"
cd "$(dirname "$0")/.."
compose=(docker compose -f docker-compose.prod.yml)

if [ $# -eq 0 ]; then
  echo "Backups available (most recent last):"
  ls -1hs "$BACKUP_DIR"/wei-*.dump
  exit 0
fi
file="$1"
[ -f "$file" ] || { echo "No such file: $file" >&2; exit 1; }

echo "This REPLACES the whole database with: $file"
read -r -p 'Type "oui" to continue: ' answer
[ "$answer" = "oui" ] || { echo "Cancelled."; exit 1; }

echo "==> Safety backup of the current state"
bash deploy/backup-db.sh

echo "==> Stopping the API (nobody writes during the restore)"
"${compose[@]}" stop api

echo "==> Restoring"
# --clean --if-exists: drop each table before recreating it. --single-transaction: if
# anything fails, nothing is changed.
"${compose[@]}" exec -T db sh -c \
  'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists --no-owner --single-transaction' < "$file"

echo "==> Starting the API again"
"${compose[@]}" start api
echo "Restored from $file"
