#!/usr/bin/env bash
# Postgres для тестов в Docker: поднимает контейнер spec-pg (данные в памяти) и печатает SPEC_PG_URL.
#   scripts/pg.sh        — запустить (если ещё не запущен)
#   scripts/pg.sh stop   — остановить и удалить
set -euo pipefail
NAME=spec-pg PORT="${SPEC_PG_PORT:-55439}" IMAGE=postgres:16.10-alpine
URL="postgres://spec:spec@localhost:$PORT/spec?sslmode=disable"

if [ "${1:-}" = "stop" ]; then docker rm -f "$NAME" >/dev/null 2>&1 || true; exit 0; fi
if [ -z "$(docker ps -q --filter "name=^${NAME}$")" ]; then
  docker rm -f "$NAME" >/dev/null 2>&1 || true
  docker run -d --name "$NAME" -p "127.0.0.1:$PORT:5432" --tmpfs /var/lib/postgresql/data \
    -e POSTGRES_USER=spec -e POSTGRES_PASSWORD=spec -e POSTGRES_DB=spec "$IMAGE" >/dev/null
fi
for _ in $(seq 1 60); do
  docker exec "$NAME" pg_isready -U spec -d spec >/dev/null 2>&1 && { echo "$URL"; exit 0; }
  sleep 0.5
done
echo "✖ Postgres не поднялся" >&2; exit 1
