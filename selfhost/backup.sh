#!/bin/bash
# Nightly backup of a self-hosted Supabase on Unraid. Add it to the User Scripts plugin.
# Edit the two folders below to match where you put things.
set -e
STACK=/mnt/user/appdata/supabase-inventory
OUT=/mnt/user/backups/supabase-inventory
DAY=$(date +%F)

mkdir -p "$OUT"
# The database (all the tables, logins and settings)
docker exec supabase-db pg_dump -U postgres -d postgres -Fc > "$OUT/db-$DAY.dump"
# The photos
tar -czf "$OUT/photos-$DAY.tar.gz" -C "$STACK/volumes" storage
# Keep 14 days
find "$OUT" -type f -mtime +14 -delete
echo "Backup finished: $OUT"
