#!/usr/bin/env bash
# ==============================================================================
# StoreVize Automated Backup & Verified Restore Script (PostgreSQL Required)
# Usage:
#   ./scripts/backup-restore.sh backup  [backup_dir]
#   ./scripts/backup-restore.sh restore <backup_file>
#   ./scripts/backup-restore.sh verify  <backup_file>
# ==============================================================================
set -euo pipefail

CMD="${1:-backup}"
RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-14}"
TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"

checksum_file() {
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum "$1" > "$1.sha256"
  else
    shasum -a 256 "$1" > "$1.sha256"
  fi
}

verify_checksum() {
  local target="$1"
  if [[ ! -f "$target.sha256" ]]; then
    echo "ERROR: Missing checksum file $target.sha256" >&2
    exit 1
  fi
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum -c "$target.sha256"
  else
    shasum -a 256 -c "$target.sha256"
  fi
}

case "$CMD" in
  backup)
    : "${DATABASE_URL:?Set DATABASE_URL to back up PostgreSQL}"
    if ! command -v pg_dump >/dev/null 2>&1; then
      echo "ERROR: pg_dump is required for PostgreSQL backups" >&2
      exit 1
    fi
    BACKUP_DIR="${2:-.backups}"
    mkdir -p "$BACKUP_DIR"
    OUT="$BACKUP_DIR/storevize-pg-${TIMESTAMP}.dump"
    pg_dump --format=custom --no-owner --no-privileges --file="$OUT" "$DATABASE_URL"
    checksum_file "$OUT"
    echo "BACKUP_OK driver=postgres file=$OUT"
    find "$BACKUP_DIR" -type f -name 'storevize-*' -mtime +"$RETENTION_DAYS" -delete 2>/dev/null || true
    ;;

  verify)
    FILE="${2:-}"
    if [[ -z "$FILE" || ! -f "$FILE" ]]; then
      echo "Usage: $0 verify <backup_file>" >&2
      exit 1
    fi
    verify_checksum "$FILE"
    pg_restore --list "$FILE" >/dev/null
    echo "VERIFY_OK driver=postgres archive=$FILE"
    ;;

  restore)
    FILE="${2:-}"
    if [[ -z "$FILE" || ! -f "$FILE" ]]; then
      echo "Usage: $0 restore <backup_file>" >&2
      exit 1
    fi
    verify_checksum "$FILE"
    : "${DATABASE_URL:?Set DATABASE_URL to restore a PostgreSQL dump}"
    pg_restore --clean --if-exists --no-owner --dbname="$DATABASE_URL" "$FILE"
    echo "RESTORE_OK driver=postgres from=$FILE"
    ;;

  *)
    echo "Unknown command: $CMD (expected backup | verify | restore)" >&2
    exit 1
    ;;
esac
