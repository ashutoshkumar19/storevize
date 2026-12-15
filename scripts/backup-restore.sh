#!/usr/bin/env bash
# ==============================================================================
# StoreVize Automated Backup & Verified Restore Script
# Supports PostgreSQL (DATABASE_URL) and local-disk JSON (.data/storevize.json)
# Usage:
#   ./scripts/backup-restore.sh backup  [backup_dir]
#   ./scripts/backup-restore.sh restore <backup_file> [target_file_or_db]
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
    BACKUP_DIR="${2:-.backups}"
    mkdir -p "$BACKUP_DIR"
    if [[ -n "${DATABASE_URL:-}" ]] && command -v pg_dump >/dev/null 2>&1; then
      OUT="$BACKUP_DIR/storevize-pg-${TIMESTAMP}.dump"
      pg_dump --format=custom --no-owner --no-privileges --file="$OUT" "$DATABASE_URL"
      checksum_file "$OUT"
      echo "BACKUP_OK driver=postgres file=$OUT"
    else
      SRC="${STOREVIZE_DATA_FILE:-.data/storevize.json}"
      if [[ ! -f "$SRC" ]]; then
        echo "ERROR: Source data file not found: $SRC" >&2
        exit 1
      fi
      OUT="$BACKUP_DIR/storevize-disk-${TIMESTAMP}.json.gz"
      gzip -c "$SRC" > "$OUT"
      checksum_file "$OUT"
      echo "BACKUP_OK driver=local-disk file=$OUT"
    fi
    # Enforce retention policy
    find "$BACKUP_DIR" -type f -name 'storevize-*' -mtime +"$RETENTION_DAYS" -delete 2>/dev/null || true
    ;;

  verify)
    FILE="${2:-}"
    if [[ -z "$FILE" || ! -f "$FILE" ]]; then
      echo "Usage: $0 verify <backup_file>" >&2
      exit 1
    fi
    verify_checksum "$FILE"
    if [[ "$FILE" == *.json.gz ]]; then
      TMP_JSON="$(mktemp)"
      trap 'rm -f "$TMP_JSON"' EXIT
      gunzip -c "$FILE" > "$TMP_JSON"
      node -e "
        const fs = require('fs');
        const data = JSON.parse(fs.readFileSync(process.argv[1], 'utf8'));
        if (!Array.isArray(data.stores) || !Array.isArray(data.products) || !Array.isArray(data.orders)) {
          throw new Error('Invalid StoreVize backup schema');
        }
        console.log('VERIFY_OK stores=' + data.stores.length + ' products=' + data.products.length + ' orders=' + data.orders.length);
      " "$TMP_JSON"
    elif [[ "$FILE" == *.dump ]]; then
      pg_restore --list "$FILE" >/dev/null
      echo "VERIFY_OK driver=postgres archive=$FILE"
    fi
    ;;

  restore)
    FILE="${2:-}"
    TARGET="${3:-.data/storevize.json}"
    if [[ -z "$FILE" || ! -f "$FILE" ]]; then
      echo "Usage: $0 restore <backup_file> [target_path]" >&2
      exit 1
    fi
    verify_checksum "$FILE"
    if [[ "$FILE" == *.dump ]]; then
      : "${DATABASE_URL:?Set DATABASE_URL to restore a PostgreSQL dump}"
      pg_restore --clean --if-exists --no-owner --dbname="$DATABASE_URL" "$FILE"
      echo "RESTORE_OK driver=postgres from=$FILE"
    elif [[ "$FILE" == *.json.gz ]]; then
      mkdir -p "$(dirname "$TARGET")"
      TMP_RESTORE="${TARGET}.restore.$$"
      gunzip -c "$FILE" > "$TMP_RESTORE"
      mv "$TMP_RESTORE" "$TARGET"
      echo "RESTORE_OK driver=local-disk to=$TARGET from=$FILE"
    else
      echo "ERROR: Unsupported backup extension: $FILE" >&2
      exit 1
    fi
    ;;

  *)
    echo "Unknown command: $CMD (expected backup | verify | restore)" >&2
    exit 1
    ;;
esac
