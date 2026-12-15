#!/bin/sh
set -eu

cd "$(dirname "$0")/.."
mkdir -p data/backups

name="chess-tutor-$(date +%Y%m%d-%H%M%S).sqlite"

docker compose -f docker-compose.yml -f docker-compose.edge.yml exec -T app node --input-type=module -e '
import fs from "node:fs";
import { DatabaseSync } from "node:sqlite";

const source = process.env.DB_DATABASE || "/var/lib/chess-tutor/database.sqlite";
const target = "/tmp/chess-tutor-backup.sqlite";
fs.rmSync(target, { force: true });
const db = new DatabaseSync(source);
const quote = String.fromCharCode(39);
db.exec(`VACUUM INTO ${quote}/tmp/chess-tutor-backup.sqlite${quote}`);
db.close();
'

docker cp chess-tutor:/tmp/chess-tutor-backup.sqlite "data/backups/$name"
docker exec chess-tutor rm -f /tmp/chess-tutor-backup.sqlite

find data/backups -type f -name 'chess-tutor-*.sqlite' -mtime +30 -delete 2>/dev/null || true
echo "backup: data/backups/$name"
