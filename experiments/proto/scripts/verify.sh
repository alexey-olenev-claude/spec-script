#!/usr/bin/env bash
# Полная проверка: модель -> сценарии -> генерация -> Go -> детерминизм.
#   scripts/verify.sh        — локально
#   scripts/verify.sh --ci   — ещё и сгенерированное в git должно совпадать с моделью
set -euo pipefail
cd "$(dirname "$0")/.."

step() { printf '\n== %s\n' "$1"; }
GEN=(out go/domain go/tests go/pg go/api)
hash() { find "${GEN[@]}" -type f \( -name 'zz_*' -o -path 'out/*' \) | sort | xargs cat | shasum; }

step "Модель (TypeSpec + проверки Spec) -> IR"
node src/tsp-to-ir.ts

step "Сценарии по модели"
node src/check.ts | grep -vE '^  ✔' | grep -v '^$'

step "Генерация (Markdown, Go)"
node src/render.ts
node src/emit-go.ts
node src/emit-pg.ts
node src/emit-http.ts

step "Инструменты: тесты планировщика миграций и сравнения API"
node --test src/*.test.ts 2>&1 | grep -E '^ℹ (pass|fail)|^✖' ; node --test src/*.test.ts >/dev/null

step "Эволюция: модель совпадает со снимком последней миграции"
node src/evolve.ts --check

step "Go: vet + тесты из сценариев"
(cd go && go vet ./... && go test -count=1 ./...)

step "Сценарии через HTTP (DTO, коды ответов, представления)"
(cd go && SPEC_VIA=http go test -count=1 ./tests/)

step "Postgres (Docker): сценарии напрямую и через HTTP, миграции = схема модели"
if [ -n "${SPEC_PG_URL:-}" ] || { command -v docker >/dev/null && docker info >/dev/null 2>&1; }; then
  url="${SPEC_PG_URL:-$(scripts/pg.sh)}"
  (cd go && SPEC_PG_URL="$url" go test -count=1 ./tests/ ./pg/ && SPEC_VIA=http SPEC_PG_URL="$url" go test -count=1 ./tests/)
else
  echo "пропущено: нет Docker и SPEC_PG_URL"
fi

step "Детерминизм: повторная генерация без изменений"
h1=$(hash); node src/tsp-to-ir.ts >/dev/null; node src/render.ts >/dev/null; node src/emit-go.ts >/dev/null; node src/emit-pg.ts >/dev/null; node src/emit-http.ts >/dev/null; h2=$(hash)
[ "$h1" = "$h2" ] && echo "regen-diff = ∅" || { echo "✖ повторная генерация дала другой результат"; exit 1; }

if [ "${1:-}" = "--ci" ]; then
  step "CI: сгенерированное в git совпадает с моделью"
  git diff --exit-code -- "${GEN[@]}" || { echo "✖ сгенерированные файлы устарели: запустите scripts/verify.sh и закоммитьте"; exit 1; }
fi

printf '\n✔ verify пройден\n'
