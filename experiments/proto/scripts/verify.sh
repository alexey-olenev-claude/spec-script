#!/usr/bin/env bash
# Полная проверка: модель -> сценарии -> генерация -> Go -> детерминизм.
#   scripts/verify.sh        — локально
#   scripts/verify.sh --ci   — ещё и сгенерированное в git должно совпадать с моделью
set -euo pipefail
cd "$(dirname "$0")/.."

step() { printf '\n== %s\n' "$1"; }
GEN=(out go/domain go/tests go/pg go/api go/kafka)
hash() { find "${GEN[@]}" -type f \( -name 'zz_*' -o -path 'out/*' \) | sort | xargs cat | shasum; }

step "Модель (TypeSpec + проверки Spec) -> IR"
node src/tsp-to-ir.ts

step "Сценарии по модели"
node src/check.ts | grep -vE '^  ✔' | grep -v '^$'

step "Генерация (Markdown: сценарии и модель, Go)"
node src/render.ts
node src/render-model.ts
node src/emit-go.ts
node src/emit-pg.ts
node src/emit-http.ts
node src/emit-events.ts

step "Инструменты: тесты планировщика миграций и сравнения API"
node --test src/*.test.ts 2>&1 | grep -E '^ℹ (pass|fail)|^✖' ; node --test src/*.test.ts >/dev/null

step "Эволюция: модель совпадает со снимком последней миграции"
node src/evolve.ts --check

step "Go: vet + тесты из сценариев"
(cd go && go vet ./... && go test -p 1 -count=1 ./...)

step "Сценарии через HTTP (DTO, коды ответов, представления)"
(cd go && SPEC_VIA=http go test -count=1 ./tests/)

docker_ok() { command -v docker >/dev/null && docker info >/dev/null 2>&1; }

step "Postgres (Docker): сценарии напрямую и через HTTP, миграции = схема модели, Relay из outbox"
if [ -n "${SPEC_PG_URL:-}" ] || docker_ok; then
  url="${SPEC_PG_URL:-$(scripts/pg.sh)}"
  # -p 1: пакеты делят одну базу и очищают таблицы
  (cd go && SPEC_PG_URL="$url" go test -p 1 -count=1 ./tests/ ./pg/ && SPEC_VIA=http SPEC_PG_URL="$url" go test -count=1 ./tests/)

  step "Kafka (Docker, Redpanda): команда -> outbox -> Relay -> Kafka -> получатель; выставление -> письмо с PDF"
  if [ -n "${SPEC_KAFKA_BROKERS:-}" ] || docker_ok; then
    brokers="${SPEC_KAFKA_BROKERS:-$(scripts/kafka.sh)}"
    (cd go && SPEC_PG_URL="$url" SPEC_KAFKA_BROKERS="$brokers" go test -p 1 -count=1 -run EndToEnd -v ./kafka/ ./impl/mail/ | grep -E '^(--- |ok|FAIL)')
  else
    echo "пропущено: нет Docker и SPEC_KAFKA_BROKERS"
  fi
else
  echo "пропущено: нет Docker и SPEC_PG_URL"
fi

step "Детерминизм: повторная генерация без изменений"
h1=$(hash); node src/tsp-to-ir.ts >/dev/null; node src/render.ts >/dev/null; node src/render-model.ts >/dev/null; node src/emit-go.ts >/dev/null; node src/emit-pg.ts >/dev/null; node src/emit-http.ts >/dev/null; node src/emit-events.ts >/dev/null; h2=$(hash)
[ "$h1" = "$h2" ] && echo "regen-diff = ∅" || { echo "✖ повторная генерация дала другой результат"; exit 1; }

if [ "${1:-}" = "--ci" ]; then
  step "CI: сгенерированное в git совпадает с моделью"
  git diff --exit-code -- "${GEN[@]}" || { echo "✖ сгенерированные файлы устарели: запустите scripts/verify.sh и закоммитьте"; exit 1; }
fi

printf '\n✔ verify пройден\n'
