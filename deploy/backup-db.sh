#!/usr/bin/env bash
# Backs up the production database into ~/backups/ on the VM, and deletes backups older
# than KEEP_DAYS. Run every night by the systemd timer (deploy/systemd/), or by hand:
#   bash deploy/backup-db.sh
# Restore one with deploy/restore-db.sh.
#
# The file is a pg_dump "custom" archive: compressed, and restorable table by table.
# The backups are ON THE VM: if the VM is destroyed, they go with it. Copy one to your
# computer from time to time (see the "Sauvegardes" section of the README).
set -euo pipefail

BACKUP_DIR="$HOME/backups"
KEEP_DAYS=14

cd "$(dirname "$0")/.."
mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR" # the dumps contain personal data: only you can read them

file="$BACKUP_DIR/wei-$(date +%Y-%m-%d_%H%M).dump"
# Written under a temporary name first, so a failed backup never looks like a good one.
docker compose -f docker-compose.prod.yml exec -T db \
  sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --format=custom' > "$file.part"

# A real dump of this database is several kB; a tiny file means something went wrong.
if [ "$(stat -c %s "$file.part")" -lt 1000 ]; then
  echo "Backup too small, something is wrong: $file.part" >&2
  exit 1
fi
mv "$file.part" "$file"
chmod 600 "$file"
echo "Backup written: $file ($(du -h "$file" | cut -f1))"

find "$BACKUP_DIR" -name 'wei-*.dump' -mtime +"$KEEP_DAYS" -print -delete
find "$BACKUP_DIR" -name '*.part' -mtime +1 -delete
